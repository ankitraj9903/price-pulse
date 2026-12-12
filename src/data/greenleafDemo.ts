import demo from './greenleafDemo.json' with { type: 'json' };
import type {
  CompetitorListing,
  LabeledMatchPair,
  Product,
} from '../types/pricing';

// A single fixture feeds both the UI and the SQLite seed so demo data stays in sync.
const now = new Date();
export const DEMO_REFERENCE_DATE = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
export const DEMO_BUSINESS_NAME = demo.businessName;
export const GREENLEAF_PRODUCTS = demo.products as Product[];
export const GREENLEAF_COMPETITOR_LISTINGS = demo.competitorListings as CompetitorListing[];
export const LABELED_MATCH_PAIRS = demo.labeledMatchPairs as LabeledMatchPair[];

const csvCell = (value: string | number | boolean) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

export const SAMPLE_CATALOGUE_CSV = [
  ['sku', 'name', 'cost', 'current_price', 'stock', 'pack_size', 'pack_unit', 'category', 'brand', 'sales_m1', 'sales_m2', 'sales_m3', 'is_premium'],
  ...GREENLEAF_PRODUCTS.map((product) => [
    product.sku,
    product.name,
    product.cost,
    product.currentPrice,
    product.stock,
    product.packSize,
    product.packUnit,
    product.category,
    product.brand,
    ...product.monthlySales,
    Boolean(product.isPremiumPositioning),
  ]),
].map((row) => row.map(csvCell).join(',')).join('\n');

