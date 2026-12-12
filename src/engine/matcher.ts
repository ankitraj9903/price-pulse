import type {
  CompetitorListing,
  LabeledMatchPair,
  Product,
  UnitMatch,
} from '../types/pricing';
import {
  computeStandardUnitPrice,
  getUnitFamily,
  scaleCompetitorPriceToPack,
} from './unitParser.ts';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'pure',
  'natural',
  'certified',
  'premium',
  'grade',
  'pack',
  'jar',
  'bottle',
  'pouch',
  'box',
  'organic',
  '100',
  'fresh',
  'value',
  'saver',
  'combo',
]);

const SYNONYMS: Record<string, string> = {
  haldi: 'turmeric',
  tulsi: 'basil',
  makhana: 'foxnut',
  foxnuts: 'foxnut',
  fox: 'foxnut',
  nuts: 'nut',
  acv: 'vinegar',
  ghee: 'ghee',
  bilona: 'bilona',
  a2: 'a2',
  wood: 'coldpressed',
  cold: 'coldpressed',
  pressed: 'coldpressed',
  coldpressed: 'coldpressed',
  virgin: 'coldpressed',
  unrefined: 'raw',
  wild: 'raw',
  powdered: 'powder',
  seeds: 'seed',
  flakes: 'flake',
  oats: 'oat',
  almonds: 'almond',
  cashews: 'cashew',
  walnuts: 'walnut',
  raisins: 'raisin',
  dates: 'date',
  tea: 'tea',
  leaves: 'leaf',
  leaf: 'leaf',
  beans: 'bean',
  coffee: 'coffee',
  jaggery: 'jaggery',
  gur: 'jaggery',
  salt: 'salt',
  pink: 'himalayan',
  rock: 'himalayan',
  sendha: 'himalayan',
  namak: 'salt',
  amla: 'gooseberry',
  triphala: 'triphala',
  moringa: 'moringa',
  flax: 'flaxseed',
  flaxseeds: 'flaxseed',
  linseed: 'flaxseed',
  quinoa: 'quinoa',
  millet: 'millet',
  millets: 'millet',
  ragi: 'ragi',
  finger: 'ragi',
  dal: 'lentil',
  moong: 'moong',
  toor: 'toor',
  chana: 'chickpea',
  besan: 'gramflour',
  flour: 'flour',
  atta: 'wheatflour',
  wheat: 'wheat',
};

const CORE_PRODUCT_ANCHORS = new Set([
  'honey',
  'ashwagandha',
  'coconut',
  'turmeric',
  'chia',
  'pumpkin',
  'sunflower',
  'watermelon',
  'quinoa',
  'ghee',
  'vinegar',
  'moringa',
  'triphala',
  'tea',
  'coffee',
  'almond',
  'cashew',
  'walnut',
  'foxnut',
  'jaggery',
  'flaxseed',
  'oat',
  'ragi',
  'moong',
  'toor',
  'wheatflour',
  'gramflour',
  'peanut',
  'sesame',
  'mustard',
  'olive',
  'cinnamon',
  'cardamom',
  'pepper',
  'cumin',
  'ginger',
  'spirulina',
  'stevia',
  'gooseberry',
  'tulsi',
  'chamomile',
  'hibiscus',
  'rose',
  'neem',
  'brahmi',
  'shatavari',
  'giloy',
  'salt',
  'sugar',
  'date',
  'raisin',
  'matcha',
]);

export function tokenizeTitle(title: string): string[] {
  const cleaned = title
    .toLowerCase()
    .replace(/\b\d+(?:\.\d+)?\s*(kg|kgs|g|gm|gms|grams|gram|ml|l|ltr|litre|litres|pcs|pc|tabs|caps|bags)\b/g, ' ')
    .replace(/\b\d+\s*[x×]\s*\d+\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ');

  const rawTokens = cleaned.split(/\s+/).filter((t) => t.length >= 2);
  const out: string[] = [];

  for (const tok of rawTokens) {
    if (/^\d+$/.test(tok)) continue;
    if (STOP_WORDS.has(tok)) continue;
    const mapped = SYNONYMS[tok] ?? tok;
    if (!out.includes(mapped)) {
      out.push(mapped);
    }
  }
  return out;
}

export function computeTitleSimilarity(titleA: string, titleB: string): {
  score: number;
  reasons: string[];
} {
  const tokensA = tokenizeTitle(titleA);
  const tokensB = tokenizeTitle(titleB);

  if (tokensA.length === 0 || tokensB.length === 0) {
    return { score: 0, reasons: [] };
  }

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);

  const intersection: string[] = [];
  for (const t of setA) {
    if (setB.has(t)) intersection.push(t);
  }

  if (intersection.length === 0) {
    return { score: 0, reasons: [] };
  }

  // Check core anchor alignment so "Organic Coconut Oil" doesn't match "Organic Olive Oil"
  const anchorsA = tokensA.filter((t) => CORE_PRODUCT_ANCHORS.has(t));
  const anchorsB = tokensB.filter((t) => CORE_PRODUCT_ANCHORS.has(t));
  if (anchorsA.length > 0 && anchorsB.length > 0) {
    const sharedAnchors = anchorsA.filter((a) => setB.has(a));
    if (sharedAnchors.length === 0) {
      return { score: 0.1, reasons: ['Different core ingredient'] };
    }
  }

  const unionCount = new Set([...tokensA, ...tokensB]).size;
  const jaccard = intersection.length / unionCount;

  // Recall of product's key tokens
  const recall = intersection.length / tokensA.length;

  // Check form factor mismatch (e.g. "oil" vs "flour" or "powder" vs "capsule" or "honey" vs "vinegar")
  const formTokens = ['oil', 'powder', 'capsule', 'tablet', 'butter', 'tea', 'vinegar', 'flour', 'honey', 'salt', 'ghee', 'syrup'];
  const formsA = formTokens.filter((f) => setA.has(f));
  const formsB = formTokens.filter((f) => setB.has(f));
  let formPenalty = 0;
  if (formsA.length > 0 && formsB.length > 0) {
    const sharedForm = formsA.some((f) => formsB.includes(f));
    if (!sharedForm) {
      formPenalty = 0.45;
    }
  }

  const rawScore = Math.max(0, 0.55 * jaccard + 0.45 * recall - formPenalty);
  const reasons: string[] = [];
  if (intersection.length > 0) {
    reasons.push(`Matched terms: ${intersection.slice(0, 4).join(', ')}`);
  }
  if (formPenalty > 0) {
    reasons.push('Form factor mismatch penalized');
  }

  return {
    score: Math.round(rawScore * 100) / 100,
    reasons,
  };
}

export function daysBetweenIso(olderDateIso: string, referenceDateIso: string): number {
  const d1 = new Date(olderDateIso).getTime();
  const d2 = new Date(referenceDateIso).getTime();
  if (Number.isNaN(d1) || Number.isNaN(d2)) return 0;
  return Math.max(0, Math.round((d2 - d1) / (1000 * 60 * 60 * 24)));
}

export const MATCH_THRESHOLD = 0.45;
export const STALE_DAYS_THRESHOLD = 14;

/**
 * Matches a single business Product against all CompetitorListings,
 * filtering by compatible unit family and normalizing prices to the product's pack size.
 */
export function matchProductToMarket(
  product: Product,
  listings: CompetitorListing[],
  referenceDateIso: string
): UnitMatch[] {
  const productFamily = getUnitFamily(product.packUnit);
  const matches: UnitMatch[] = [];

  for (const listing of listings) {
    const listingFamily = getUnitFamily(listing.packUnit);
    if (productFamily !== listingFamily) continue;

    const { score, reasons } = computeTitleSimilarity(product.name, listing.title);
    if (score < MATCH_THRESHOLD) continue;

    const equivalentPackPrice = scaleCompetitorPriceToPack(
      listing.price,
      listing.packSize,
      listing.packUnit,
      product.packSize,
      product.packUnit
    );
    if (equivalentPackPrice === null) continue;

    const { unitPrice, label } = computeStandardUnitPrice(
      listing.price,
      listing.packSize,
      listing.packUnit
    );

    const daysOld = daysBetweenIso(listing.fetchedAt, referenceDateIso);
    const isStale = daysOld > STALE_DAYS_THRESHOLD;

    const fullReasons = [...reasons];
    if (
      listing.packSize !== product.packSize ||
      listing.packUnit !== product.packUnit
    ) {
      fullReasons.push(
        `Pack normalized (${listing.packSize}${listing.packUnit} → ${product.packSize}${product.packUnit})`
      );
    }

    matches.push({
      listing,
      competitorUnitPrice: unitPrice,
      equivalentPackPrice,
      unitDisplayLabel: label,
      matchScore: score,
      matchReasons: fullReasons,
      daysOld,
      isStale,
    });
  }

  // Sort freshest & highest match score first
  return matches.sort((a, b) => {
    if (a.isStale !== b.isStale) return a.isStale ? 1 : -1;
    return b.matchScore - a.matchScore;
  });
}

export interface MatchAccuracyReport {
  totalPairs: number;
  correctCount: number;
  accuracyPct: number;
  truePositives: number;
  trueNegatives: number;
  falsePositives: number;
  falseNegatives: number;
  results: Array<{
    pair: LabeledMatchPair;
    predictedMatch: boolean;
    score: number;
    isCorrect: boolean;
  }>;
}

/**
 * Evaluates product matcher precision/accuracy against a hand-labeled benchmark of pairs.
 */
export function evaluateMatchAccuracy(
  pairs: LabeledMatchPair[],
  products: Product[],
  listings: CompetitorListing[]
): MatchAccuracyReport {
  const productBySku = new Map(products.map((p) => [p.sku, p]));
  const listingById = new Map(listings.map((l) => [l.id, l]));

  let truePositives = 0;
  let trueNegatives = 0;
  let falsePositives = 0;
  let falseNegatives = 0;

  const results = pairs.map((pair) => {
    const product = productBySku.get(pair.productSku);
    const listing = listingById.get(pair.competitorId);

    let score = 0;
    let familyMatches = true;
    if (product && listing) {
      familyMatches = getUnitFamily(product.packUnit) === getUnitFamily(listing.packUnit);
    }

    if (familyMatches) {
      score = computeTitleSimilarity(pair.productName, pair.competitorTitle).score;
    }

    const predictedMatch = familyMatches && score >= MATCH_THRESHOLD;
    const isCorrect = predictedMatch === pair.expectedMatch;

    if (predictedMatch && pair.expectedMatch) truePositives++;
    else if (!predictedMatch && !pair.expectedMatch) trueNegatives++;
    else if (predictedMatch && !pair.expectedMatch) falsePositives++;
    else falseNegatives++;

    return { pair, predictedMatch, score, isCorrect };
  });

  const correctCount = truePositives + trueNegatives;
  const accuracyPct =
    pairs.length > 0 ? Math.round((correctCount / pairs.length) * 1000) / 10 : 0;

  return {
    totalPairs: pairs.length,
    correctCount,
    accuracyPct,
    truePositives,
    trueNegatives,
    falsePositives,
    falseNegatives,
    results,
  };
}

