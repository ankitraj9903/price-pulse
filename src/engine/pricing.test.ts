import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStandardUnitPrice,
  parsePackFromTitle,
  scaleCompetitorPriceToPack,
} from './unitParser.ts';
import {
  evaluateMatchAccuracy,
  matchProductToMarket,
} from './matcher.ts';
import {
  computeGuardrailFloor,
  generateProductRecommendation,
  parseCatalogueCsv,
  simulateWhatIf,
} from './recommender.ts';
import {
  DEMO_REFERENCE_DATE,
  GREENLEAF_COMPETITOR_LISTINGS,
  GREENLEAF_PRODUCTS,
  LABELED_MATCH_PAIRS,
  SAMPLE_CATALOGUE_CSV,
} from '../data/greenleafDemo.ts';

test('unitParser normalizes 500g vs 1kg correctly', () => {
  const scaled = scaleCompetitorPriceToPack(540, 500, 'g', 250, 'g');
  assert.equal(scaled, 270);

  const unit = computeStandardUnitPrice(540, 500, 'g');
  assert.equal(unit.unitPrice, 108);
  assert.equal(unit.label, '100g');

  const mismatch = scaleCompetitorPriceToPack(500, 500, 'ml', 500, 'g');
  assert.equal(mismatch, null);
});

test('parsePackFromTitle extracts single and multi-pack units', () => {
  assert.deepEqual(parsePackFromTitle('Organic Raw Honey 500 g'), {
    packSize: 500,
    packUnit: 'g',
  });
  assert.deepEqual(parsePackFromTitle('Cold Pressed Coconut Oil (1L)'), {
    packSize: 1,
    packUnit: 'l',
  });
  assert.deepEqual(parsePackFromTitle('Combo 2 x 250g Chia Seeds'), {
    packSize: 500,
    packUnit: 'g',
  });
});

test('GreenLeaf dataset contains 40 products and achieves >= 90% match accuracy on 30 labeled pairs', () => {
  assert.equal(GREENLEAF_PRODUCTS.length, 40);
  const report = evaluateMatchAccuracy(
    LABELED_MATCH_PAIRS,
    GREENLEAF_PRODUCTS,
    GREENLEAF_COMPETITOR_LISTINGS
  );
  assert.equal(report.totalPairs, 30);
  assert.ok(
    report.accuracyPct >= 90,
    `Expected >= 90% accuracy, got ${report.accuracyPct}%`
  );
});

test('stale data (>14 days) is flagged accurately', () => {
  const ashwagandha = GREENLEAF_PRODUCTS.find((p) => p.sku === 'GLO-101')!;
  const matches = matchProductToMarket(
    ashwagandha,
    GREENLEAF_COMPETITOR_LISTINGS,
    DEMO_REFERENCE_DATE
  );
  const staleMatches = matches.filter((m) => m.isStale);
  const freshMatches = matches.filter((m) => !m.isStale);
  assert.ok(staleMatches.length >= 1, 'Expected at least 1 stale match');
  assert.ok(freshMatches.length >= 1, 'Expected at least 1 fresh match');
});

test('guardrail compliance is 100% across all 40 products even at high minimum margin', () => {
  for (const minMargin of [15, 20, 30, 40]) {
    for (const product of GREENLEAF_PRODUCTS) {
      const rec = generateProductRecommendation(
        product,
        GREENLEAF_COMPETITOR_LISTINGS,
        minMargin,
        DEMO_REFERENCE_DATE
      );
      const floor = computeGuardrailFloor(product.cost, minMargin);
      assert.ok(
        rec.recommendedPrice >= floor,
        `SKU ${product.sku} violated guardrail: rec ${rec.recommendedPrice} < floor ${floor}`
      );
      assert.ok(
        rec.recommendedMarginPct >= minMargin - 0.1,
        `SKU ${product.sku} margin ${rec.recommendedMarginPct}% < ${minMargin}%`
      );
    }
  }
});

test('identifies overpriced and underpriced demo stories and simulates what-if', () => {
  const recs = GREENLEAF_PRODUCTS.map((p) =>
    generateProductRecommendation(
      p,
      GREENLEAF_COMPETITOR_LISTINGS,
      20,
      DEMO_REFERENCE_DATE
    )
  );
  const overpriced = recs.filter((r) => r.position.positionLabel === 'Overpriced');
  const underpriced = recs.filter((r) => r.position.positionLabel === 'Underpriced');
  const premium = recs.filter((r) => r.position.positionLabel === 'Premium Niche');

  assert.ok(overpriced.length >= 3, 'Expected multiple overpriced products');
  assert.ok(underpriced.length >= 3, 'Expected multiple underpriced products');
  assert.ok(premium.length >= 2, 'Expected premium niche positioning items');

  const ashwagandhaRec = recs.find((r) => r.sku === 'GLO-101')!;
  assert.equal(ashwagandhaRec.position.positionLabel, 'Overpriced');
  assert.ok(ashwagandhaRec.recommendedPrice < ashwagandhaRec.product.currentPrice);

  const honeyRec = recs.find((r) => r.sku === 'GLO-109')!;
  assert.equal(honeyRec.position.positionLabel, 'Underpriced');
  assert.ok(honeyRec.recommendedPrice > honeyRec.product.currentPrice);

  const pumpkinRec = recs.find((r) => r.sku === 'GLO-137')!;
  assert.equal(pumpkinRec.matches.length, 1);
  assert.equal(pumpkinRec.matches[0].listing.id, 'CMP-137-A');

  const whatIf = simulateWhatIf(ashwagandhaRec, ashwagandhaRec.recommendedPrice);
  assert.equal(whatIf.belowGuardrail, false);
  assert.ok(whatIf.projectedMonthlyUnits > ashwagandhaRec.expectedMonthlyUnitsCurrent);
});

test('CSV parser parses valid catalogue and rejects invalid rows/headers', () => {
  const valid = parseCatalogueCsv(SAMPLE_CATALOGUE_CSV);
  assert.equal(valid.errors.length, 0);
  assert.equal(valid.products.length, 40);

  const missingHeader = parseCatalogueCsv('sku,name\nA1,Test');
  assert.ok(missingHeader.errors.length > 0);

  const badPrice = parseCatalogueCsv(
    'sku,name,cost,current_price,stock,pack_size,pack_unit\nA1,Test,-50,100,10,500,g'
  );
  assert.ok(badPrice.errors.length > 0);
  assert.equal(badPrice.products.length, 0);
});

