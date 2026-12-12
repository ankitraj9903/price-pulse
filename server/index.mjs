import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { extname, join, resolve, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDirectory = resolve(projectRoot, 'data');
const databasePath = resolve(process.env.PRICE_PULSE_DB_PATH || join(dataDirectory, 'price-pulse.sqlite'));
const seed = JSON.parse(readFileSync(join(projectRoot, 'src', 'data', 'greenleafDemo.json'), 'utf8'));
const port = Number(process.env.PORT || 3001);
const appUsername = process.env.APP_USERNAME || '';
const appPassword = process.env.APP_PASSWORD || '';
const allowedUnits = new Set(['g', 'kg', 'ml', 'l', 'pcs']);
const allowedSourceTypes = new Set([
  'official_api',
  'open_dataset',
  'robots_allowed_public',
  'synthetic_benchmark',
]);

if (Boolean(appUsername) !== Boolean(appPassword)) {
  throw new Error('Set both APP_USERNAME and APP_PASSWORD, or leave both unset.');
}

mkdirSync(dirname(databasePath), { recursive: true });
const SQL = await initSqlJs({
  locateFile: (file) => join(projectRoot, 'node_modules', 'sql.js', 'dist', file),
});
let db = existsSync(databasePath)
  ? new SQL.Database(new Uint8Array(readFileSync(databasePath)))
  : new SQL.Database();

db.run('PRAGMA foreign_keys = ON');
db.run(`
  CREATE TABLE IF NOT EXISTS business_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    business_name TEXT NOT NULL,
    min_margin_pct REAL NOT NULL DEFAULT 20 CHECK (min_margin_pct >= 0 AND min_margin_pct <= 85),
    alert_threshold_pct REAL NOT NULL DEFAULT 5 CHECK (alert_threshold_pct >= 3 AND alert_threshold_pct <= 20)
  );
  CREATE TABLE IF NOT EXISTS products (
    sku TEXT PRIMARY KEY COLLATE NOCASE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    brand TEXT NOT NULL DEFAULT '',
    cost REAL NOT NULL CHECK (cost > 0),
    current_price REAL NOT NULL CHECK (current_price > 0),
    stock INTEGER NOT NULL CHECK (stock >= 0),
    pack_size REAL NOT NULL CHECK (pack_size > 0),
    pack_unit TEXT NOT NULL,
    sales_m1 INTEGER NOT NULL DEFAULT 0 CHECK (sales_m1 >= 0),
    sales_m2 INTEGER NOT NULL DEFAULT 0 CHECK (sales_m2 >= 0),
    sales_m3 INTEGER NOT NULL DEFAULT 0 CHECK (sales_m3 >= 0),
    is_premium_positioning INTEGER NOT NULL DEFAULT 0,
    demand_signal TEXT,
    demand_boost_pct REAL NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS competitor_listings (
    id TEXT PRIMARY KEY,
    competitor_name TEXT NOT NULL,
    title TEXT NOT NULL,
    price REAL NOT NULL CHECK (price > 0),
    pack_size REAL NOT NULL CHECK (pack_size > 0),
    pack_unit TEXT NOT NULL,
    source_name TEXT NOT NULL,
    source_type TEXT NOT NULL,
    fetched_at TEXT NOT NULL,
    in_stock INTEGER NOT NULL,
    previous_price REAL
  );
  CREATE TABLE IF NOT EXISTS product_decisions (
    sku TEXT PRIMARY KEY COLLATE NOCASE REFERENCES products(sku) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('accepted', 'rejected')),
    accepted_price REAL,
    decided_at TEXT NOT NULL,
    CHECK ((status = 'accepted' AND accepted_price IS NOT NULL) OR status = 'rejected')
  );
  CREATE INDEX IF NOT EXISTS idx_listings_fetched_at ON competitor_listings(fetched_at);
`);

function rows(sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const result = [];
    while (statement.step()) result.push(statement.getAsObject());
    return result;
  } finally {
    statement.free();
  }
}

function run(sql, params = []) {
  db.run(sql, params);
}

function persistDatabase() {
  const temporaryPath = `${databasePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    writeFileSync(temporaryPath, Buffer.from(db.export()));
    renameSync(temporaryPath, databasePath);
  } catch (error) {
    try { if (existsSync(temporaryPath)) unlinkSync(temporaryPath); } catch { /* best effort cleanup */ }
    throw error;
  }
}

function transaction(work) {
  run('BEGIN IMMEDIATE');
  try {
    work();
    run('COMMIT');
    persistDatabase();
  } catch (error) {
    try { run('ROLLBACK'); } catch { /* transaction may already have committed */ }
    throw error;
  }
}

function insertProduct(product) {
  const [salesM1, salesM2, salesM3] = product.monthlySales;
  run(
    `INSERT INTO products (
      sku, name, category, brand, cost, current_price, stock, pack_size, pack_unit,
      sales_m1, sales_m2, sales_m3, is_premium_positioning, demand_signal, demand_boost_pct
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      product.sku,
      product.name,
      product.category,
      product.brand,
      product.cost,
      product.currentPrice,
      product.stock,
      product.packSize,
      product.packUnit,
      salesM1,
      salesM2,
      salesM3,
      product.isPremiumPositioning ? 1 : 0,
      product.demandSignal ?? null,
      product.demandBoostPct ?? 0,
    ],
  );
}

function insertListing(listing) {
  run(
    `INSERT INTO competitor_listings (
      id, competitor_name, title, price, pack_size, pack_unit, source_name,
      source_type, fetched_at, in_stock, previous_price
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      listing.id,
      listing.competitorName,
      listing.title,
      listing.price,
      listing.packSize,
      listing.packUnit,
      listing.sourceName,
      listing.sourceType,
      listing.fetchedAt,
      listing.inStock ? 1 : 0,
      listing.previousPrice ?? null,
    ],
  );
}

function seedDemo() {
  transaction(() => {
    run(
      'INSERT OR IGNORE INTO business_settings (id, business_name, min_margin_pct, alert_threshold_pct) VALUES (1, ?, 20, 5)',
      [seed.businessName],
    );
    for (const product of seed.products) insertProduct(product);
    for (const listing of seed.competitorListings) insertListing(listing);
  });
}

if (rows('SELECT id FROM business_settings WHERE id = 1').length === 0) seedDemo();

function mapProduct(row) {
  return {
    sku: row.sku,
    name: row.name,
    category: row.category,
    brand: row.brand,
    cost: Number(row.cost),
    currentPrice: Number(row.current_price),
    stock: Number(row.stock),
    packSize: Number(row.pack_size),
    packUnit: row.pack_unit,
    monthlySales: [Number(row.sales_m1), Number(row.sales_m2), Number(row.sales_m3)],
    isPremiumPositioning: Boolean(row.is_premium_positioning),
    ...(row.demand_signal ? { demandSignal: row.demand_signal } : {}),
    demandBoostPct: Number(row.demand_boost_pct),
  };
}

function mapListing(row) {
  return {
    id: row.id,
    competitorName: row.competitor_name,
    title: row.title,
    price: Number(row.price),
    packSize: Number(row.pack_size),
    packUnit: row.pack_unit,
    sourceName: row.source_name,
    sourceType: row.source_type,
    fetchedAt: row.fetched_at,
    inStock: Boolean(row.in_stock),
    ...(row.previous_price == null ? {} : { previousPrice: Number(row.previous_price) }),
  };
}

function getProducts() {
  return rows('SELECT * FROM products ORDER BY sku COLLATE NOCASE').map(mapProduct);
}

function getListings() {
  return rows('SELECT * FROM competitor_listings ORDER BY fetched_at DESC, competitor_name').map(mapListing);
}

function getDecisions() {
  const decisions = {};
  for (const row of rows('SELECT * FROM product_decisions')) {
    decisions[row.sku] = {
      status: row.status,
      ...(row.accepted_price == null ? {} : { acceptedPrice: Number(row.accepted_price) }),
      decidedAt: row.decided_at,
    };
  }
  return decisions;
}

function getState() {
  const settings = rows('SELECT * FROM business_settings WHERE id = 1')[0];
  if (!settings) throw new Error('Business settings are missing. Reset the demo to initialize the database.');
  return {
    businessName: settings.business_name,
    minMarginPct: Number(settings.min_margin_pct),
    alertThresholdPct: Number(settings.alert_threshold_pct),
    products: getProducts(),
    competitorListings: getListings(),
    decisions: getDecisions(),
  };
}

function validateProduct(value, index) {
  const fail = (message) => { throw httpError(400, `Product ${index + 1}: ${message}`); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('must be an object.');
  const product = value;
  if (typeof product.sku !== 'string' || !product.sku.trim() || product.sku.trim().length > 80) fail('SKU is required and must be at most 80 characters.');
  if (typeof product.name !== 'string' || !product.name.trim() || product.name.trim().length > 240) fail('name is required and must be at most 240 characters.');
  for (const key of ['cost', 'currentPrice', 'packSize']) {
    if (!Number.isFinite(product[key]) || product[key] <= 0 || product[key] > 100_000_000) fail(`${key} must be a positive number.`);
  }
  if (!Number.isInteger(product.stock) || product.stock < 0 || product.stock > 2_000_000_000) fail('stock must be a non-negative whole number.');
  if (!allowedUnits.has(product.packUnit)) fail('packUnit must be g, kg, ml, l, or pcs.');
  if (!Array.isArray(product.monthlySales) || product.monthlySales.length !== 3 || product.monthlySales.some((n) => !Number.isInteger(n) || n < 0)) {
    fail('monthlySales must contain three non-negative whole numbers.');
  }
  if (product.isPremiumPositioning != null && typeof product.isPremiumPositioning !== 'boolean') fail('isPremiumPositioning must be true or false.');
  if (product.demandBoostPct != null && !Number.isFinite(product.demandBoostPct)) fail('demandBoostPct must be a number.');
  return {
    sku: product.sku.trim(),
    name: product.name.trim(),
    category: typeof product.category === 'string' ? product.category.trim() : '',
    brand: typeof product.brand === 'string' ? product.brand.trim() : '',
    cost: Number(product.cost),
    currentPrice: Number(product.currentPrice),
    stock: Number(product.stock),
    packSize: Number(product.packSize),
    packUnit: product.packUnit,
    monthlySales: product.monthlySales.map(Number),
    isPremiumPositioning: Boolean(product.isPremiumPositioning),
    ...(typeof product.demandSignal === 'string' && product.demandSignal.trim() ? { demandSignal: product.demandSignal.trim() } : {}),
    demandBoostPct: Number(product.demandBoostPct ?? 0),
  };
}

function validateProducts(value) {
  if (!Array.isArray(value)) throw httpError(400, 'products must be an array.');
  if (value.length > 20_000) throw httpError(413, 'A catalogue can contain at most 20,000 products.');
  const products = value.map(validateProduct);
  const skuKeys = products.map(({ sku }) => sku.toLocaleLowerCase());
  if (new Set(skuKeys).size !== skuKeys.length) throw httpError(400, 'Each product SKU must be unique (case-insensitive).');
  return products;
}

function validateListing(value, index) {
  const fail = (message) => { throw httpError(400, `Listing ${index + 1}: ${message}`); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('must be an object.');
  const listing = value;
  for (const key of ['id', 'competitorName', 'title', 'sourceName']) {
    if (typeof listing[key] !== 'string' || !listing[key].trim() || listing[key].trim().length > 240) fail(`${key} is required and must be at most 240 characters.`);
  }
  if (!Number.isFinite(listing.price) || listing.price <= 0 || listing.price > 100_000_000) fail('price must be a positive number.');
  if (!Number.isFinite(listing.packSize) || listing.packSize <= 0) fail('packSize must be a positive number.');
  if (!allowedUnits.has(listing.packUnit)) fail('packUnit must be g, kg, ml, l, or pcs.');
  if (!allowedSourceTypes.has(listing.sourceType)) fail('sourceType must identify an official API, open dataset, allowed public page, or synthetic benchmark.');
  if (typeof listing.fetchedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(listing.fetchedAt) || Number.isNaN(Date.parse(`${listing.fetchedAt}T00:00:00Z`)) || new Date(`${listing.fetchedAt}T00:00:00Z`).toISOString().slice(0, 10) !== listing.fetchedAt) {
    fail('fetchedAt must be a valid YYYY-MM-DD date.');
  }
  if (typeof listing.inStock !== 'boolean') fail('inStock must be true or false.');
  if (listing.previousPrice != null && (!Number.isFinite(listing.previousPrice) || listing.previousPrice <= 0)) fail('previousPrice must be a positive number when provided.');
  return {
    id: listing.id.trim(),
    competitorName: listing.competitorName.trim(),
    title: listing.title.trim(),
    price: Number(listing.price),
    packSize: Number(listing.packSize),
    packUnit: listing.packUnit,
    sourceName: listing.sourceName.trim(),
    sourceType: listing.sourceType,
    fetchedAt: listing.fetchedAt,
    inStock: listing.inStock,
    ...(listing.previousPrice == null ? {} : { previousPrice: Number(listing.previousPrice) }),
  };
}

function validateListings(value) {
  if (!Array.isArray(value) || value.length < 1) throw httpError(400, 'listings must be a non-empty array.');
  if (value.length > 20_000) throw httpError(413, 'A market-data import can contain at most 20,000 listings.');
  const listings = value.map(validateListing);
  const ids = listings.map(({ id }) => id.toLocaleLowerCase());
  if (new Set(ids).size !== ids.length) throw httpError(400, 'Listing IDs must be unique within an import.');
  return listings;
}

function readSettings() {
  return rows('SELECT * FROM business_settings WHERE id = 1')[0];
}

function decisionDate(value) {
  if (value == null) return new Date().toISOString().slice(0, 10);
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw httpError(400, 'decidedAt must be a valid YYYY-MM-DD date.');
  }
  return value;
}

function validateDecision(value, seen = new Set()) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'Each decision must be an object.');
  const sku = typeof value.sku === 'string' ? value.sku.trim() : '';
  if (!sku) throw httpError(400, 'Decision SKU is required.');
  const key = sku.toLocaleLowerCase();
  if (seen.has(key)) throw httpError(400, `Duplicate decision for SKU ${sku}.`);
  seen.add(key);
  if (value.status !== 'accepted' && value.status !== 'rejected') throw httpError(400, 'Decision status must be accepted or rejected.');
  return {
    sku,
    status: value.status,
    acceptedPrice: value.status === 'accepted' ? Number(value.acceptedPrice) : null,
    decidedAt: decisionDate(value.decidedAt),
  };
}

function saveDecisions(values) {
  if (!Array.isArray(values) || values.length < 1 || values.length > 20_000) throw httpError(400, 'decisions must be a non-empty array.');
  const seen = new Set();
  const decisions = values.map((value) => validateDecision(value, seen));
  const settings = readSettings();
  const marginFloor = Number(settings.min_margin_pct);
  const validated = decisions.map((decision) => {
    const product = rows('SELECT sku, cost FROM products WHERE sku = ? COLLATE NOCASE', [decision.sku])[0];
    if (!product) throw httpError(404, `Product ${decision.sku} was not found.`);
    if (decision.status === 'accepted') {
      if (!Number.isFinite(decision.acceptedPrice) || decision.acceptedPrice <= 0) throw httpError(400, `Accepted price for ${decision.sku} must be positive.`);
      const minimumPrice = Math.ceil(Number(product.cost) / (1 - marginFloor / 100));
      if (decision.acceptedPrice < minimumPrice) throw httpError(422, `Accepted price for ${decision.sku} is below its ₹${minimumPrice} margin-guardrail floor.`);
    }
    return { ...decision, sku: product.sku };
  });

  transaction(() => {
    for (const decision of validated) {
      run(
        `INSERT INTO product_decisions (sku, status, accepted_price, decided_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(sku) DO UPDATE SET status = excluded.status, accepted_price = excluded.accepted_price, decided_at = excluded.decided_at`,
        [decision.sku, decision.status, decision.acceptedPrice, decision.decidedAt],
      );
    }
  });
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function readJson(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw httpError(413, 'Request body exceeds the 2 MB limit.');
    chunks.push(chunk);
  }
  if (size === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw httpError(400, 'Request body must contain valid JSON.');
  }
}

function sendJson(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  response.end(body);
}

function constantTimeMatch(actual, expected) {
  const actualBytes = Buffer.from(actual);
  const expectedBytes = Buffer.from(expected);
  return actualBytes.length === expectedBytes.length && timingSafeEqual(actualBytes, expectedBytes);
}

function hasValidCredentials(request) {
  const authorization = request.headers.authorization || '';
  const match = authorization.match(/^Basic\s+([A-Za-z0-9+/]+=*)$/i);
  if (!match) return false;
  let credentials;
  try {
    credentials = Buffer.from(match[1], 'base64').toString('utf8');
  } catch {
    return false;
  }
  const separator = credentials.indexOf(':');
  if (separator < 0) return false;
  return constantTimeMatch(credentials.slice(0, separator), appUsername) &&
    constantTimeMatch(credentials.slice(separator + 1), appPassword);
}

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function serveProductionFile(pathname, response) {
  const distDirectory = resolve(projectRoot, 'dist');
  const requestedPath = decodeURIComponent(pathname);
  let filePath = resolve(distDirectory, `.${requestedPath}`);
  if (filePath !== distDirectory && !filePath.startsWith(`${distDirectory}${sep}`)) {
    sendJson(response, 403, { error: 'Forbidden.' });
    return;
  }
  if (pathname.endsWith('/') || pathname === '/') filePath = join(distDirectory, 'index.html');
  if (!existsSync(filePath) && !extname(requestedPath)) filePath = join(distDirectory, 'index.html');
  if (!existsSync(filePath)) {
    sendJson(response, 404, { error: 'Page not found.' });
    return;
  }
  const content = readFileSync(filePath);
  response.writeHead(200, {
    'content-type': mimeTypes[extname(filePath)] || 'application/octet-stream',
    'content-length': content.length,
    'cache-control': extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  });
  response.end(content);
}

async function handleApi(request, response, url) {
  const { pathname } = url;
  const method = request.method || 'GET';

  if (method === 'GET' && pathname === '/api/health') {
    sendJson(response, 200, { ok: true, database: 'sqlite', products: getProducts().length });
    return;
  }
  if (method === 'GET' && pathname === '/api/state') {
    sendJson(response, 200, getState());
    return;
  }
  if (method === 'GET' && pathname === '/api/products') {
    sendJson(response, 200, { products: getProducts() });
    return;
  }
  if (method === 'GET' && pathname === '/api/market-data') {
    sendJson(response, 200, { competitorListings: getListings() });
    return;
  }
  if ((method === 'POST' && pathname === '/api/market-data') || (method === 'POST' && pathname === '/api/market-data/import')) {
    const body = await readJson(request);
    const listings = validateListings(body.listings ?? [body.listing ?? body]);
    transaction(() => {
      for (const listing of listings) {
        run(
          `INSERT INTO competitor_listings (
            id, competitor_name, title, price, pack_size, pack_unit, source_name,
            source_type, fetched_at, in_stock, previous_price
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET competitor_name = excluded.competitor_name,
            title = excluded.title, price = excluded.price, pack_size = excluded.pack_size,
            pack_unit = excluded.pack_unit, source_name = excluded.source_name,
            source_type = excluded.source_type, fetched_at = excluded.fetched_at,
            in_stock = excluded.in_stock, previous_price = excluded.previous_price`,
          [listing.id, listing.competitorName, listing.title, listing.price, listing.packSize,
            listing.packUnit, listing.sourceName, listing.sourceType, listing.fetchedAt,
            listing.inStock ? 1 : 0, listing.previousPrice ?? null],
        );
      }
    });
    sendJson(response, 200, getState());
    return;
  }
  const listingMatch = pathname.match(/^\/api\/market-data\/([^/]+)$/);
  if (listingMatch && method === 'DELETE') {
    const id = decodeURIComponent(listingMatch[1]);
    transaction(() => run('DELETE FROM competitor_listings WHERE id = ?', [id]));
    sendJson(response, 200, getState());
    return;
  }
  if (method === 'GET' && pathname === '/api/decisions') {
    sendJson(response, 200, { decisions: getDecisions() });
    return;
  }
  if (method === 'PUT' && pathname === '/api/settings') {
    const body = await readJson(request);
    const current = readSettings();
    const businessName = body.businessName == null ? current.business_name : String(body.businessName).trim();
    const minMarginPct = body.minMarginPct == null ? Number(current.min_margin_pct) : Number(body.minMarginPct);
    const alertThresholdPct = body.alertThresholdPct == null ? Number(current.alert_threshold_pct) : Number(body.alertThresholdPct);
    if (!businessName || businessName.length > 120) throw httpError(400, 'businessName is required and must be at most 120 characters.');
    if (!Number.isFinite(minMarginPct) || minMarginPct < 0 || minMarginPct > 85) throw httpError(400, 'minMarginPct must be between 0 and 85.');
    if (!Number.isFinite(alertThresholdPct) || alertThresholdPct < 3 || alertThresholdPct > 20) throw httpError(400, 'alertThresholdPct must be between 3 and 20.');
    transaction(() => run(
      'UPDATE business_settings SET business_name = ?, min_margin_pct = ?, alert_threshold_pct = ? WHERE id = 1',
      [businessName, minMarginPct, alertThresholdPct],
    ));
    sendJson(response, 200, getState());
    return;
  }
  if ((method === 'PUT' && pathname === '/api/products') || (method === 'POST' && pathname === '/api/products/import')) {
    const body = await readJson(request);
    const products = validateProducts(body.products);
    const businessName = body.businessName == null ? readSettings().business_name : String(body.businessName).trim();
    if (!businessName || businessName.length > 120) throw httpError(400, 'businessName must be at most 120 characters.');
    transaction(() => {
      run('DELETE FROM product_decisions');
      run('DELETE FROM products');
      for (const product of products) insertProduct(product);
      run('UPDATE business_settings SET business_name = ? WHERE id = 1', [businessName]);
    });
    sendJson(response, 200, getState());
    return;
  }
  if (method === 'POST' && pathname === '/api/decisions/bulk') {
    const body = await readJson(request);
    saveDecisions(body.decisions);
    sendJson(response, 200, getState());
    return;
  }
  const decisionMatch = pathname.match(/^\/api\/decisions\/([^/]+)$/);
  if (decisionMatch && method === 'POST') {
    const body = await readJson(request);
    saveDecisions([{ ...body, sku: decodeURIComponent(decisionMatch[1]) }]);
    sendJson(response, 200, getState());
    return;
  }
  if (decisionMatch && method === 'DELETE') {
    const sku = decodeURIComponent(decisionMatch[1]);
    transaction(() => run('DELETE FROM product_decisions WHERE sku = ? COLLATE NOCASE', [sku]));
    sendJson(response, 200, getState());
    return;
  }
  if (method === 'POST' && pathname === '/api/demo/reset') {
    transaction(() => {
      run('DELETE FROM product_decisions');
      run('DELETE FROM products');
      run('DELETE FROM competitor_listings');
      run('UPDATE business_settings SET business_name = ?, min_margin_pct = 20, alert_threshold_pct = 5 WHERE id = 1', [seed.businessName]);
      for (const product of seed.products) insertProduct(product);
      for (const listing of seed.competitorListings) insertListing(listing);
    });
    sendJson(response, 200, getState());
    return;
  }

  sendJson(response, 404, { error: 'API route not found.' });
}

const server = createServer(async (request, response) => {
  let url;
  try {
    url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (appPassword && url.pathname !== '/api/health' && !hasValidCredentials(request)) {
      response.writeHead(401, {
        'www-authenticate': 'Basic realm="Price Pulse", charset="UTF-8"',
        'cache-control': 'no-store',
        'content-type': 'text/plain; charset=utf-8',
      });
      response.end('Authentication required.');
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      await handleApi(request, response, url);
      return;
    }
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (request.method === 'HEAD') {
        response.writeHead(200);
        response.end();
      } else {
        serveProductionFile(url.pathname, response);
      }
      return;
    }
    sendJson(response, 405, { error: 'Method not allowed.' });
  } catch (error) {
    console.error(`[api] ${request.method} ${url?.pathname || ''}:`, error);
    if (!response.headersSent) sendJson(response, error.status || 500, { error: error.status ? error.message : 'Internal server error.' });
    else response.destroy();
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Price Pulse API and SQLite database listening on http://localhost:${port}`);
  console.log(`SQLite file: ${databasePath}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

