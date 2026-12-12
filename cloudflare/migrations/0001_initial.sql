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
