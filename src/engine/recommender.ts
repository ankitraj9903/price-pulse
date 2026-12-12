import type {
  ActionType,
  CompetitorListing,
  CsvParseResult,
  PositionLabel,
  PriceAlert,
  PriceRecommendation,
  Product,
  RecommendationStatus,
  UnitMatch,
  UnitType,
  WhatIfResult,
} from '../types/pricing';
import { matchProductToMarket } from './matcher.ts';
import { normalizeUnitToken } from './unitParser.ts';

/**
 * Guardrail floor price given unit cost and minimum gross margin percentage (0..85).
 * Ensures Gross Margin % = (Price - Cost) / Price >= minMarginPct / 100.
 */
export function computeGuardrailFloor(cost: number, minMarginPct: number): number {
  const clampedMargin = Number.isFinite(minMarginPct)
    ? Math.max(0, Math.min(85, minMarginPct))
    : 20;
  const safeCost = Number.isFinite(cost) ? Math.max(0, cost) : 0;
  const floor = safeCost / (1 - clampedMargin / 100);
  return Math.ceil(floor);
}

export function computeGrossMarginPct(price: number, cost: number): number {
  if (price <= 0) return 0;
  return Math.round(((price - cost) / price) * 1000) / 10;
}

/**
 * Computes weighted median of matched competitor equivalent pack prices.
 * Fresh matches get weight 1.0, stale matches (>14d) get weight 0.35.
 */
export function computeWeightedMarketStats(matches: UnitMatch[]): {
  min: number;
  median: number;
  max: number;
} | null {
  if (matches.length === 0) return null;

  const prices = matches.map((m) => m.equivalentPackPrice).sort((a, b) => a - b);
  const min = prices[0];
  const max = prices[prices.length - 1];

  const weighted = matches
    .map((m) => ({
      price: m.equivalentPackPrice,
      weight: m.isStale ? 0.35 : 1.0,
    }))
    .sort((a, b) => a.price - b.price);

  const totalWeight = weighted.reduce((acc, item) => acc + item.weight, 0);
  let cumulative = 0;
  let median = weighted[0].price;

  for (const item of weighted) {
    cumulative += item.weight;
    if (cumulative >= totalWeight / 2) {
      median = item.price;
      break;
    }
  }

  return {
    min: Math.round(min),
    median: Math.round(median),
    max: Math.round(max),
  };
}

/**
 * Estimates price elasticity from category baseline and 3-month sales trend.
 * Always negative (e.g., -1.35 means a 10% price cut lifts volume by ~13.5%).
 */
export function estimateProductElasticity(product: Product): number {
  const cat = product.category.toLowerCase();
  let baseElasticity = -1.25;

  if (cat.includes('staple') || cat.includes('grain') || cat.includes('oil')) {
    baseElasticity = -1.45;
  } else if (cat.includes('herb') || cat.includes('supplement') || cat.includes('tea')) {
    baseElasticity = -1.15;
  } else if (cat.includes('honey') || cat.includes('nut') || cat.includes('seed')) {
    baseElasticity = -1.3;
  }

  if (product.isPremiumPositioning) {
    baseElasticity = -0.65;
  }

  const [m1, , m3] = product.monthlySales;
  const trendRatio = m1 > 0 ? (m3 - m1) / m1 : 0;

  // Falling sales on a non-premium product signals higher price sensitivity / churn recovery potential
  if (!product.isPremiumPositioning && trendRatio <= -0.35) {
    baseElasticity -= 0.7;
  } else if (!product.isPremiumPositioning && trendRatio < -0.15) {
    baseElasticity -= 0.3;
  } else if (trendRatio > 0.2) {
    // Strong organic demand is slightly less price-elastic
    baseElasticity += 0.15;
  }

  return Math.round(Math.min(-0.4, Math.max(-2.35, baseElasticity)) * 100) / 100;
}

export function projectUnitsAtPrice(
  baseUnits: number,
  currentPrice: number,
  targetPrice: number,
  elasticity: number,
  demandBoostPct = 0
): number {
  if (baseUnits <= 0) return 0;
  if (currentPrice <= 0 || targetPrice <= 0) return baseUnits;
  const priceRatio = targetPrice / currentPrice;
  // Constant elasticity demand curve with gentle dampening at extremes
  const elasticityMultiplier = Math.pow(priceRatio, elasticity);
  const demandMultiplier = 1 + demandBoostPct / 100;
  const rawUnits = baseUnits * elasticityMultiplier * demandMultiplier;
  return Math.max(1, Math.round(rawUnits));
}

export function generateProductRecommendation(
  product: Product,
  listings: CompetitorListing[],
  minMarginPct: number,
  referenceDateIso: string,
  existingStatus: RecommendationStatus = 'pending',
  decidedAt?: string
): PriceRecommendation {
  const matches = matchProductToMarket(product, listings, referenceDateIso);
  const freshMatchesCount = matches.filter((m) => !m.isStale).length;
  const staleMatchesCount = matches.filter((m) => m.isStale).length;
  const competitorStockouts = matches.filter((m) => !m.listing.inStock).length;

  const appliedMinMarginPct = Number.isFinite(minMarginPct)
    ? Math.max(0, Math.min(85, minMarginPct))
    : 20;
  const guardrailFloorPrice = computeGuardrailFloor(product.cost, appliedMinMarginPct);
  const elasticity = estimateProductElasticity(product);

  const [m1, m2, m3] = product.monthlySales;
  const latestUnits = Math.max(0, m3);
  const salesTrendPct = m1 > 0 ? Math.round(((m3 - m1) / m1) * 100) : 0;

  const availableMatches = matches.filter((match) => match.listing.inStock);
  const stats = computeWeightedMarketStats(availableMatches);
  const marketMin = stats ? stats.min : product.currentPrice;
  const marketMedian = stats ? stats.median : product.currentPrice;
  const marketMax = stats ? stats.max : product.currentPrice;

  const vsMedianPct =
    marketMedian > 0
      ? Math.round(((product.currentPrice - marketMedian) / marketMedian) * 1000) / 10
      : 0;

  const rangeSpan = Math.max(1, marketMax - marketMin);
  const percentileRaw = ((product.currentPrice - marketMin) / rangeSpan) * 100;
  const marketPercentile = Math.max(0, Math.min(100, Math.round(percentileRaw)));

  let positionLabel: PositionLabel = 'Competitive';
  let actionType: ActionType = 'hold_price';
  let rawRecommendedPrice = product.currentPrice;
  let reasonSummary = '';
  let positioningAdvice = '';

  const currentMarginPct = computeGrossMarginPct(product.currentPrice, product.cost);
  const demandBoost = product.demandBoostPct ?? 0;

  if (availableMatches.length === 0) {
    positionLabel = product.currentPrice < guardrailFloorPrice
      ? 'Underpriced'
      : product.isPremiumPositioning
        ? 'Premium Niche'
        : 'Competitive';
    actionType = product.currentPrice < guardrailFloorPrice ? 'raise_price' : 'hold_price';
    rawRecommendedPrice = Math.max(product.currentPrice, guardrailFloorPrice);
    reasonSummary = product.currentPrice < guardrailFloorPrice
      ? `Current price breaches your ${appliedMinMarginPct}% margin floor; raise it to at least ₹${guardrailFloorPrice}. No available market price is used.`
      : matches.length === 0
        ? 'No comparable market listing is available; holding above your minimum margin floor.'
        : 'All comparable listings are out of stock; holding above your minimum margin floor until an available price is observed.';
    positioningAdvice = product.currentPrice < guardrailFloorPrice
      ? 'Correct the margin floor first, then review a comparable in-stock price before making another change.'
      : 'Wait for an available, comparable listing before changing price to follow the market.';
  } else if (product.isPremiumPositioning) {
    positionLabel = 'Premium Niche';
    if (product.currentPrice < guardrailFloorPrice) {
      rawRecommendedPrice = guardrailFloorPrice;
      actionType = 'raise_price';
      reasonSummary = `Current price (₹${product.currentPrice}) sits below your ${appliedMinMarginPct}% margin guardrail. Raised to floor ₹${guardrailFloorPrice}.`;
    } else if (competitorStockouts >= 1 && salesTrendPct >= 0 && latestUnits > 0) {
      rawRecommendedPrice = Math.round(product.currentPrice * 1.04);
      actionType = 'raise_price';
      reasonSummary = `${competitorStockouts} competitor listing(s) out of stock with steady demand (${salesTrendPct >= 0 ? '+' : ''}${salesTrendPct}% 3-mo trend). Small +4% premium capture.`;
    } else {
      rawRecommendedPrice = product.currentPrice;
      actionType = 'premium_hold';
      reasonSummary = `Positioned ${vsMedianPct >= 0 ? '+' : ''}${vsMedianPct}% vs market median with recent sales of ${latestUnits} units/mo.`;
    }
    positioningAdvice =
      'This is a differentiated premium SKU — do not compete on price. Highlight single-origin quality and organic certification.';
  } else if (
    (vsMedianPct >= 10 && salesTrendPct <= -8) ||
    (vsMedianPct >= 10 && product.currentPrice > marketMax * 1.08)
  ) {
    // OVERPRICED
    positionLabel = 'Overpriced';
    actionType = 'lower_price';
    // Target upper-competitive band (~4% above market median) so we recover volume without starting a race to the bottom
    const target = Math.round(marketMedian * 1.04);
    rawRecommendedPrice = Math.min(product.currentPrice - 5, target);
    if (rawRecommendedPrice < guardrailFloorPrice) {
      rawRecommendedPrice = guardrailFloorPrice;
    }
    if (rawRecommendedPrice >= product.currentPrice) {
      // Already constrained by guardrail floor
      actionType = 'hold_price';
      rawRecommendedPrice = Math.max(product.currentPrice, guardrailFloorPrice);
      reasonSummary = `Priced ${vsMedianPct}% above market median (₹${marketMedian}) with ${salesTrendPct}% sales drop, but your ${appliedMinMarginPct}% margin floor (₹${guardrailFloorPrice}) prevents cutting further.`;
      positioningAdvice =
        'Protect margin floor; bundle with a fast-mover or negotiate supplier cost before discounting.';
    } else {
      reasonSummary = `Priced ${vsMedianPct}% above market median (₹${marketMedian}) while 3-month sales dropped ${Math.abs(salesTrendPct)}% (${m1} → ${m3} units). Aligning near median recovers lost volume.`;
      positioningAdvice =
        'Re-anchor near market median rather than matching the lowest discounter.';
    }
  } else if (
    vsMedianPct <= -8 &&
    (salesTrendPct >= 5 || currentMarginPct < appliedMinMarginPct + 6 || latestUnits >= 30)
  ) {
    // UNDERPRICED
    positionLabel = 'Underpriced';
    actionType = 'raise_price';
    // Move up toward 96% of market median (or higher if competitor stockouts / festival boost)
    const upliftFactor = competitorStockouts > 0 || demandBoost > 0 ? 1.0 : 0.96;
    rawRecommendedPrice = Math.max(
      product.currentPrice + 5,
      Math.round(marketMedian * upliftFactor),
      guardrailFloorPrice
    );
    const pctRaise = Math.round(
      ((rawRecommendedPrice - product.currentPrice) / product.currentPrice) * 100
    );
    const demandContext = salesTrendPct >= 5 || latestUnits >= 30
      ? `with strong demand (${m1} → ${m3} units/mo) and `
      : 'with ';
    reasonSummary = `Priced ${Math.abs(vsMedianPct)}% below market median (₹${marketMedian}) ${demandContext}thin ${currentMarginPct}% margin. Raising +${pctRaise}% preserves competitiveness while lifting profit.`;
    positioningAdvice =
      'High velocity confirms pricing power; raise gradually while staying just under the market median.';
  } else if (product.currentPrice < guardrailFloorPrice) {
    positionLabel = 'Underpriced';
    actionType = 'raise_price';
    rawRecommendedPrice = guardrailFloorPrice;
    reasonSummary = `Current price ₹${product.currentPrice} breaches your ${appliedMinMarginPct}% minimum margin guardrail (floor ₹${guardrailFloorPrice}).`;
    positioningAdvice = 'Immediate guardrail correction required to protect unit economics.';
  } else {
    positionLabel = 'Competitive';
    if (competitorStockouts >= 2 && demandBoost > 0) {
      actionType = 'raise_price';
      rawRecommendedPrice = Math.round(product.currentPrice * 1.05);
      reasonSummary = `Market competitive, and ${competitorStockouts} rivals are out of stock during ${product.demandSignal || 'peak demand'}. Capture +5% seasonal margin.`;
      positioningAdvice = 'Tight competitor supply supports a temporary 5% margin lift.';
    } else {
      actionType = 'hold_price';
      rawRecommendedPrice = product.currentPrice;
      reasonSummary = `Well aligned (${vsMedianPct >= 0 ? '+' : ''}${vsMedianPct}% vs market median ₹${marketMedian}) with ${currentMarginPct}% gross margin.`;
      positioningAdvice = 'Hold current price and monitor competitor updates weekly.';
    }
  }

  // Hard 100% Guardrail Enforcement
  let guardrailApplied = false;
  let recommendedPrice = Math.round(rawRecommendedPrice);
  if (recommendedPrice < guardrailFloorPrice) {
    recommendedPrice = guardrailFloorPrice;
    guardrailApplied = true;
  }

  const recommendedMarginPct = computeGrossMarginPct(recommendedPrice, product.cost);

  const expectedMonthlyUnitsCurrent = latestUnits;
  const expectedMonthlyUnitsRecommended =
    recommendedPrice === product.currentPrice && demandBoost === 0
      ? expectedMonthlyUnitsCurrent
      : projectUnitsAtPrice(
          expectedMonthlyUnitsCurrent,
          product.currentPrice,
          recommendedPrice,
          elasticity,
          demandBoost
        );

  const expectedMonthlyRevenueCurrent = expectedMonthlyUnitsCurrent * product.currentPrice;
  const expectedMonthlyRevenueRecommended =
    expectedMonthlyUnitsRecommended * recommendedPrice;

  const expectedMonthlyMarginCurrent =
    expectedMonthlyUnitsCurrent * (product.currentPrice - product.cost);
  const expectedMonthlyMarginRecommended =
    expectedMonthlyUnitsRecommended * (recommendedPrice - product.cost);

  return {
    sku: product.sku,
    product,
    matches,
    freshMatchesCount,
    staleMatchesCount,
    competitorStockouts,
    position: {
      minMarketPrice: marketMin,
      medianMarketPrice: marketMedian,
      maxMarketPrice: marketMax,
      yourPriceVsMedianPct: vsMedianPct,
      positionLabel,
      marketPercentile,
    },
    recommendedPrice,
    guardrailFloorPrice,
    guardrailApplied,
    minMarginPct: appliedMinMarginPct,
    currentMarginPct,
    recommendedMarginPct,
    estimatedElasticity: elasticity,
    expectedMonthlyUnitsCurrent,
    expectedMonthlyUnitsRecommended,
    expectedMonthlyRevenueCurrent,
    expectedMonthlyRevenueRecommended,
    expectedMonthlyMarginCurrent,
    expectedMonthlyMarginRecommended,
    expectedMonthlyMarginDelta:
      expectedMonthlyMarginRecommended - expectedMonthlyMarginCurrent,
    expectedMonthlyRevenueDelta:
      expectedMonthlyRevenueRecommended - expectedMonthlyRevenueCurrent,
    reasonSummary,
    positioningAdvice,
    actionType,
    status: existingStatus,
    decidedAt,
  };
}

export function simulateWhatIf(
  rec: PriceRecommendation,
  testPrice: number
): WhatIfResult {
  const safePrice = Number.isFinite(testPrice)
    ? Math.max(1, Math.round(testPrice))
    : rec.recommendedPrice;
  const marginPct = computeGrossMarginPct(safePrice, rec.product.cost);
  const belowGuardrail = safePrice < rec.guardrailFloorPrice;

  const projectedMonthlyUnits = projectUnitsAtPrice(
    rec.expectedMonthlyUnitsCurrent,
    rec.product.currentPrice,
    safePrice,
    rec.estimatedElasticity,
    rec.product.demandBoostPct ?? 0
  );

  const projectedMonthlyRevenue = projectedMonthlyUnits * safePrice;
  const projectedMonthlyGrossMargin =
    projectedMonthlyUnits * (safePrice - rec.product.cost);

  return {
    testPrice: safePrice,
    marginPct,
    belowGuardrail,
    guardrailFloorPrice: rec.guardrailFloorPrice,
    projectedMonthlyUnits,
    projectedMonthlyRevenue,
    projectedMonthlyGrossMargin,
    deltaMarginRupees: projectedMonthlyGrossMargin - rec.expectedMonthlyMarginCurrent,
    deltaRevenueRupees: projectedMonthlyRevenue - rec.expectedMonthlyRevenueCurrent,
    deltaUnits: projectedMonthlyUnits - rec.expectedMonthlyUnitsCurrent,
  };
}

export function generateCompetitorAlerts(
  recommendations: PriceRecommendation[],
  thresholdPct: number
): PriceAlert[] {
  const alerts: PriceAlert[] = [];
  for (const rec of recommendations) {
    for (const m of rec.matches) {
      const l = m.listing;
      if (!l.inStock) {
        alerts.push({
          id: `alert-oos-${rec.sku}-${l.id}`,
          sku: rec.sku,
          productName: rec.product.name,
          competitorName: l.competitorName,
          oldPrice: l.previousPrice ?? l.price,
          newPrice: l.price,
          pctChange: 0,
          sourceName: l.sourceName,
          fetchedAt: l.fetchedAt,
          daysOld: m.daysOld,
          isStale: m.isStale,
          alertType: 'stockout',
        });
      }
      if (l.previousPrice && l.previousPrice > 0) {
        const pct = Math.round(((l.price - l.previousPrice) / l.previousPrice) * 1000) / 10;
        if (Math.abs(pct) >= thresholdPct) {
          alerts.push({
            id: `alert-price-${rec.sku}-${l.id}`,
            sku: rec.sku,
            productName: rec.product.name,
            competitorName: l.competitorName,
            oldPrice: l.previousPrice,
            newPrice: l.price,
            pctChange: pct,
            sourceName: l.sourceName,
            fetchedAt: l.fetchedAt,
            daysOld: m.daysOld,
            isStale: m.isStale,
            alertType: pct < 0 ? 'drop' : 'hike',
          });
        }
      }
    }
  }
  return alerts.sort((a, b) => Math.abs(b.pctChange) - Math.abs(a.pctChange));
}

function parseCsvRecords(csvText: string): { rows: string[][]; error?: string } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let quoteClosed = false;

  const pushRecord = () => {
    row.push(cell.trim());
    if (row.some((value) => value.length > 0)) rows.push(row);
    row = [];
    cell = '';
    quoteClosed = false;
  };

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
        quoteClosed = true;
      } else {
        cell += ch;
      }
      continue;
    }

    if (quoteClosed) {
      if (ch === ',') {
        row.push(cell.trim());
        cell = '';
        quoteClosed = false;
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        pushRecord();
      } else if (!/\s/.test(ch)) {
        return { rows: [], error: 'CSV contains characters after a closing quote.' };
      }
      continue;
    }

    if (ch === '"') {
      if (cell.trim()) return { rows: [], error: 'CSV contains a quote inside an unquoted value.' };
      cell = '';
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushRecord();
    } else {
      cell += ch;
    }
  }

  if (inQuotes) return { rows: [], error: 'CSV contains an unclosed quoted value.' };
  if (cell.length > 0 || row.length > 0 || quoteClosed) pushRecord();
  return { rows };
}

/** Parses and validates a business catalogue CSV. */
export function parseCatalogueCsv(csvText: string): CsvParseResult {
  const parsedCsv = parseCsvRecords(csvText);
  if (parsedCsv.error) {
    return { products: [], errors: [parsedCsv.error], warnings: [] };
  }

  if (parsedCsv.rows.length < 2) {
    return {
      products: [],
      errors: ['CSV must include a header row and at least one product row.'],
      warnings: [],
    };
  }

  const headers = parsedCsv.rows[0].map((header) => header.toLowerCase().replace(/\s+/g, '_'));
  const duplicates = headers.filter((header, index) => headers.indexOf(header) !== index);
  if (duplicates.length > 0) {
    return {
      products: [],
      errors: [`Duplicate CSV columns: ${[...new Set(duplicates)].join(', ')}`],
      warnings: [],
    };
  }

  const required = ['sku', 'name', 'cost', 'current_price', 'stock', 'pack_size', 'pack_unit'];
  const missing = required.filter((column) => !headers.includes(column));
  if (missing.length > 0) {
    return { products: [], errors: [`Missing required CSV columns: ${missing.join(', ')}`], warnings: [] };
  }

  const idx = (column: string) => headers.indexOf(column);
  const products: Product[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenSkus = new Set<string>();
  const salesColumns = ['sales_m1', 'sales_m2', 'sales_m3'];
  const hasSalesHistory = salesColumns.some((column) => idx(column) >= 0);
  let blankSalesHistory = false;

  if (!hasSalesHistory) {
    warnings.push('No sales history columns supplied; sales projections will be shown as zero until history is added.');
  }

  for (let r = 1; r < parsedCsv.rows.length; r++) {
    const cols = parsedCsv.rows[r];
    const rowNum = r + 1;
    if (cols.length !== headers.length) {
      errors.push(`Row ${rowNum}: expected ${headers.length} columns but found ${cols.length}.`);
      continue;
    }

    const value = (column: string) => cols[idx(column)]?.trim() ?? '';
    const sku = value('sku');
    const name = value('name');
    const skuKey = sku.toLowerCase();
    const cost = Number(value('cost'));
    const currentPrice = Number(value('current_price'));
    const stock = Number(value('stock'));
    const packSize = Number(value('pack_size'));
    const packUnitRaw = value('pack_unit');
    const packUnit = normalizeUnitToken(packUnitRaw);
    let invalidRow = false;

    if (!sku || !name) {
      errors.push(`Row ${rowNum}: sku and name cannot be empty.`);
      continue;
    }
    if (seenSkus.has(skuKey)) {
      errors.push(`Row ${rowNum} (${sku}): SKU is duplicated.`);
      continue;
    }
    if (!Number.isFinite(cost) || cost <= 0) {
      errors.push(`Row ${rowNum} (${sku}): cost must be a positive number.`);
      invalidRow = true;
    }
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
      errors.push(`Row ${rowNum} (${sku}): current_price must be a positive number.`);
      invalidRow = true;
    }
    if (!value('stock') || !Number.isInteger(stock) || stock < 0) {
      errors.push(`Row ${rowNum} (${sku}): stock must be a whole number zero or greater.`);
      invalidRow = true;
    }
    if (!Number.isFinite(packSize) || packSize <= 0 || !packUnit || (packUnit === 'pcs' && !Number.isInteger(packSize))) {
      errors.push(`Row ${rowNum} (${sku}): invalid pack_size or pack_unit ("${packUnitRaw}"). Use g, kg, ml, l, or a whole number of pcs.`);
      invalidRow = true;
    }

    const monthlySales = [0, 0, 0];
    for (let month = 0; month < salesColumns.length; month++) {
      const column = salesColumns[month];
      if (idx(column) < 0) continue;
      const raw = value(column);
      if (!raw) {
        blankSalesHistory = true;
        continue;
      }
      const units = Number(raw);
      if (!Number.isInteger(units) || units < 0) {
        errors.push(`Row ${rowNum} (${sku}): ${column} must be a whole number zero or greater.`);
        invalidRow = true;
      } else {
        monthlySales[month] = units;
      }
    }
    if (invalidRow) continue;
    seenSkus.add(skuKey);

    const premiumValue = value('is_premium').toLowerCase();
    const isPremium = ['true', '1', 'yes'].includes(premiumValue);
    if (premiumValue && !['true', '1', 'yes', 'false', '0', 'no'].includes(premiumValue)) {
      warnings.push(`Row ${rowNum} (${sku}): unrecognized is_premium value treated as false.`);
    }

    products.push({
      sku,
      name,
      category: value('category') || 'General',
      brand: value('brand') || 'House Brand',
      cost,
      currentPrice,
      stock,
      packSize,
      packUnit: packUnit as UnitType,
      monthlySales: monthlySales as [number, number, number],
      isPremiumPositioning: isPremium,
    });
  }

  if (blankSalesHistory) {
    warnings.push('Blank sales history cells were treated as zero units for those months.');
  }
  return { products, errors, warnings };
}

