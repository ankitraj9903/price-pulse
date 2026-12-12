import type { UnitFamily, UnitType } from '../types/pricing';

export interface ParsedPack {
  packSize: number;
  packUnit: UnitType;
}

export function getUnitFamily(unit: UnitType): UnitFamily {
  if (unit === 'g' || unit === 'kg') return 'mass';
  if (unit === 'ml' || unit === 'l') return 'volume';
  return 'count';
}

/**
 * Converts a pack size + unit into canonical base units:
 * - mass -> grams (g)
 * - volume -> milliliters (ml)
 * - count -> pieces (pcs)
 */
export function toBaseQuantity(packSize: number, unit: UnitType): number {
  if (packSize <= 0 || !Number.isFinite(packSize)) {
    throw new Error(`Invalid pack size: ${packSize}`);
  }
  switch (unit) {
    case 'kg':
      return packSize * 1000;
    case 'g':
      return packSize;
    case 'l':
      return packSize * 1000;
    case 'ml':
      return packSize;
    case 'pcs':
      return packSize;
  }
}

/**
 * Returns the standard display denominator for unit price comparison:
 * - mass: per 100 g
 * - volume: per 100 ml
 * - count: per 1 pc
 */
export function getStandardUnitDenominator(family: UnitFamily): {
  divisor: number;
  label: string;
} {
  if (family === 'mass') return { divisor: 100, label: '100g' };
  if (family === 'volume') return { divisor: 100, label: '100ml' };
  return { divisor: 1, label: 'pc' };
}

/**
 * Computes unit price in standard denominator (e.g., ₹ / 100g)
 */
export function computeStandardUnitPrice(
  price: number,
  packSize: number,
  unit: UnitType
): { unitPrice: number; label: string; family: UnitFamily } {
  const family = getUnitFamily(unit);
  const baseQty = toBaseQuantity(packSize, unit);
  const { divisor, label } = getStandardUnitDenominator(family);
  const unitPrice = (price / baseQty) * divisor;
  return {
    unitPrice: Math.round(unitPrice * 100) / 100,
    label,
    family,
  };
}

/**
 * Scales a competitor's price to match the target product's exact pack quantity.
 * E.g., a ₹480 1kg competitor pack compared to a 500g business product -> ₹240 equivalent.
 */
export function scaleCompetitorPriceToPack(
  competitorPrice: number,
  competitorPackSize: number,
  competitorUnit: UnitType,
  targetPackSize: number,
  targetUnit: UnitType
): number | null {
  if (getUnitFamily(competitorUnit) !== getUnitFamily(targetUnit)) {
    return null;
  }
  const compBase = toBaseQuantity(competitorPackSize, competitorUnit);
  const targetBase = toBaseQuantity(targetPackSize, targetUnit);
  const scaled = (competitorPrice / compBase) * targetBase;
  return Math.round(scaled * 100) / 100;
}

/**
 * Parses pack size & unit from a raw product title string such as
 * "Organic Raw Honey 500 g", "Cold Pressed Coconut Oil (1L)", "2 x 250g".
 */
export function parsePackFromTitle(title: string): ParsedPack | null {
  const normalized = title.toLowerCase();

  // Handle multi-pack like "2 x 250g" or "2x500ml"
  const multiMatch = normalized.match(
    /(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|l|pcs|pc|tabs|tablets|caps|capsules|bags)\b/
  );
  if (multiMatch) {
    const count = parseFloat(multiMatch[1]);
    const qty = parseFloat(multiMatch[2]);
    const rawUnit = multiMatch[3];
    const unit = normalizeUnitToken(rawUnit);
    if (unit && count > 0 && qty > 0) {
      return { packSize: count * qty, packUnit: unit };
    }
  }

  const singleMatch = normalized.match(
    /(\d+(?:\.\d+)?)\s*(kg|kgs|grams|gram|gm|gms|g|ml|ltr|litre|litres|l|pcs|pc|pieces|tabs|tablets|caps|capsules|bags)\b/
  );
  if (singleMatch) {
    const qty = parseFloat(singleMatch[1]);
    const unit = normalizeUnitToken(singleMatch[2]);
    if (unit && qty > 0) {
      return { packSize: qty, packUnit: unit };
    }
  }

  return null;
}

export function normalizeUnitToken(raw: string): UnitType | null {
  const t = raw.trim().toLowerCase();
  if (t === 'kg' || t === 'kgs' || t === 'kilogram' || t === 'kilograms') return 'kg';
  if (t === 'g' || t === 'gm' || t === 'gms' || t === 'gram' || t === 'grams') return 'g';
  if (t === 'ml' || t === 'milliliter' || t === 'millilitre') return 'ml';
  if (t === 'l' || t === 'ltr' || t === 'litre' || t === 'litres' || t === 'liter') return 'l';
  if (
    t === 'pcs' ||
    t === 'pc' ||
    t === 'piece' ||
    t === 'pieces' ||
    t === 'tabs' ||
    t === 'tablets' ||
    t === 'caps' ||
    t === 'capsules' ||
    t === 'bags' ||
    t === 'pack'
  ) {
    return 'pcs';
  }
  return null;
}

export function formatPack(packSize: number, unit: UnitType): string {
  return `${packSize} ${unit}`;
}

