export type UnitType = 'g' | 'kg' | 'ml' | 'l' | 'pcs';

export type UnitFamily = 'mass' | 'volume' | 'count';

export type SourceType =
  | 'official_api'
  | 'open_dataset'
  | 'robots_allowed_public'
  | 'synthetic_benchmark';

export type RecommendationStatus = 'pending' | 'accepted' | 'rejected';

export type PositionLabel =
  | 'Overpriced'
  | 'Underpriced'
  | 'Competitive'
  | 'Premium Niche';

export type ActionType =
  | 'lower_price'
  | 'raise_price'
  | 'hold_price'
  | 'premium_hold';

export interface Product {
  sku: string;
  name: string;
  category: string;
  brand: string;
  cost: number;
  currentPrice: number;
  stock: number;
  packSize: number;
  packUnit: UnitType;
  /** 3-month sales history in units: [monthMinus3, monthMinus2, lastMonth] */
  monthlySales: [number, number, number];
  isPremiumPositioning?: boolean;
  demandSignal?: string;
  demandBoostPct?: number;
}

export interface CompetitorListing {
  id: string;
  competitorName: string;
  title: string;
  price: number;
  packSize: number;
  packUnit: UnitType;
  sourceName: string;
  sourceType: SourceType;
  fetchedAt: string; // YYYY-MM-DD
  inStock: boolean;
  previousPrice?: number;
}

export interface UnitMatch {
  listing: CompetitorListing;
  /** Competitor's price normalized to 100g / 100ml / 1pc */
  competitorUnitPrice: number;
  /** Competitor's price scaled to the exact pack size of the business's product */
  equivalentPackPrice: number;
  unitDisplayLabel: string;
  matchScore: number;
  matchReasons: string[];
  daysOld: number;
  isStale: boolean;
}

export interface PricePosition {
  minMarketPrice: number;
  medianMarketPrice: number;
  maxMarketPrice: number;
  yourPriceVsMedianPct: number;
  positionLabel: PositionLabel;
  /** 0 to 100 scale relative to min..max range (clamped) */
  marketPercentile: number;
}

export interface PriceRecommendation {
  sku: string;
  product: Product;
  matches: UnitMatch[];
  freshMatchesCount: number;
  staleMatchesCount: number;
  competitorStockouts: number;
  position: PricePosition;
  recommendedPrice: number;
  guardrailFloorPrice: number;
  guardrailApplied: boolean;
  minMarginPct: number;
  currentMarginPct: number;
  recommendedMarginPct: number;
  estimatedElasticity: number;
  expectedMonthlyUnitsCurrent: number;
  expectedMonthlyUnitsRecommended: number;
  expectedMonthlyRevenueCurrent: number;
  expectedMonthlyRevenueRecommended: number;
  expectedMonthlyMarginCurrent: number;
  expectedMonthlyMarginRecommended: number;
  expectedMonthlyMarginDelta: number;
  expectedMonthlyRevenueDelta: number;
  reasonSummary: string;
  positioningAdvice: string;
  actionType: ActionType;
  status: RecommendationStatus;
  decidedAt?: string;
}

export interface WhatIfResult {
  testPrice: number;
  marginPct: number;
  belowGuardrail: boolean;
  guardrailFloorPrice: number;
  projectedMonthlyUnits: number;
  projectedMonthlyRevenue: number;
  projectedMonthlyGrossMargin: number;
  deltaMarginRupees: number;
  deltaRevenueRupees: number;
  deltaUnits: number;
}

export interface LabeledMatchPair {
  id: string;
  productSku: string;
  productName: string;
  productPack: string;
  competitorId: string;
  competitorTitle: string;
  expectedMatch: boolean;
}

export interface PriceAlert {
  id: string;
  sku: string;
  productName: string;
  competitorName: string;
  oldPrice: number;
  newPrice: number;
  pctChange: number;
  sourceName: string;
  fetchedAt: string;
  daysOld: number;
  isStale: boolean;
  alertType: 'drop' | 'hike' | 'stockout';
}

export interface CsvParseResult {
  products: Product[];
  errors: string[];
  warnings: string[];
}

