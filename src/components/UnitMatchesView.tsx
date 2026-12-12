import React, { useMemo, useState } from 'react';
import { Check, Scale, X } from 'lucide-react';
import type { MatchAccuracyReport } from '../engine/matcher';
import type { PriceRecommendation } from '../types/pricing';
import { computeStandardUnitPrice, formatPack } from '../engine/unitParser';

interface UnitMatchesViewProps {
  matchReport: MatchAccuracyReport;
  recommendations: PriceRecommendation[];
  onInspectSku: (sku: string) => void;
}

type PairFilter = 'all' | 'positive' | 'negative' | 'errors';

export const UnitMatchesView: React.FC<UnitMatchesViewProps> = ({
  matchReport,
  recommendations,
  onInspectSku,
}) => {
  const [pairFilter, setPairFilter] = useState<PairFilter>('all');

  const filteredPairs = useMemo(() => {
    return matchReport.results.filter((r) => {
      if (pairFilter === 'positive') return r.pair.expectedMatch;
      if (pairFilter === 'negative') return !r.pair.expectedMatch;
      if (pairFilter === 'errors') return !r.isCorrect;
      return true;
    });
  }, [matchReport, pairFilter]);

  const packNormalizedSamples = useMemo(() => {
    return recommendations
      .filter((r) =>
        r.matches.some(
          (m) =>
            m.listing.packSize !== r.product.packSize ||
            m.listing.packUnit !== r.product.packUnit
        )
      )
      .slice(0, 6);
  }, [recommendations]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Unit-Normalized Product Matching · Hand-Labeled Validation Benchmark
        </p>
        <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 mt-0.5">
          Unit Matches &amp; Pack Normalization
        </h1>
      </div>

      {/* Benchmark Summary Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Product Match Accuracy</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-teal-800 mt-1">
            {matchReport.accuracyPct}%
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {matchReport.correctCount} / {matchReport.totalPairs} labeled pairs
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">True Positives</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {matchReport.truePositives}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Cross-pack &amp; synonym matches
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">True Negatives</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {matchReport.trueNegatives}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Rejected mismatched forms/items
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Errors (FP / FN)</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {matchReport.falsePositives + matchReport.falseNegatives}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {matchReport.falsePositives} false pos · {matchReport.falseNegatives}{' '}
            false neg
          </div>
        </div>
      </section>

      {/* Live Cross-Pack Unit Normalization Examples */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900 flex items-center gap-2">
              <Scale className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Why Unit Normalization Matters (Pack Size Examples)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparing a 250 g jar directly against a 500 g pouch creates false alarms. Price Pulse scales competitor prices to ₹/100g or ₹/100ml first.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-slate-200">
          {packNormalizedSamples.map((rec) => {
            const diffMatch = rec.matches.find(
              (m) =>
                m.listing.packSize !== rPackSize(rec) ||
                m.listing.packUnit !== rec.product.packUnit
            )!;
            const yourUnit = computeStandardUnitPrice(
              rec.product.currentPrice,
              rec.product.packSize,
              rec.product.packUnit
            );
            return (
              <div key={rec.sku} className="bg-white p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onInspectSku(rec.sku)}
                    className="text-left text-xs font-semibold text-slate-900 hover:text-teal-700 hover:underline"
                  >
                    {rec.product.name}
                  </button>
                  <span className="text-[11px] font-mono text-slate-500 shrink-0">
                    {rec.sku}
                  </span>
                </div>
                <div className="text-xs text-slate-600 font-mono tabular-nums space-y-1">
                  <div>
                    Yours ({formatPack(rec.product.packSize, rec.product.packUnit)}):{' '}
                    <span className="font-semibold text-slate-900">
                      ₹{rec.product.currentPrice}
                    </span>{' '}
                    (₹{yourUnit.unitPrice}/{yourUnit.label})
                  </div>
                  <div>
                    Rival ({formatPack(diffMatch.listing.packSize, diffMatch.listing.packUnit)}):{' '}
                    <span>₹{diffMatch.listing.price}</span> →{' '}
                    <span className="font-semibold text-teal-800">
                      ₹{diffMatch.equivalentPackPrice}
                    </span>{' '}
                    equiv. (₹{diffMatch.competitorUnitPrice}/{diffMatch.unitDisplayLabel})
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 30 Hand-Labeled Pairs Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900">
              30 Hand-Labeled Product Pair Audit
            </h2>
            <p className="text-xs text-slate-500">
              Evaluated with token synonymization (haldi/turmeric, tulsi/holy basil, gur/jaggery), form-factor guard, and unit-family compatibility.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {(
              [
                ['all', `All (${matchReport.totalPairs})`],
                ['positive', 'Expected Match'],
                ['negative', 'Hard Negative'],
                ['errors', `Misclassified (${matchReport.falsePositives + matchReport.falseNegatives})`],
              ] as Array<[PairFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPairFilter(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  pairFilter === id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-4">Pair ID</th>
                <th className="py-2.5 px-3">Store Product</th>
                <th className="py-2.5 px-3">Competitor Listing</th>
                <th className="py-2.5 px-3 text-right">Score</th>
                <th className="py-2.5 px-3">Expected</th>
                <th className="py-2.5 px-3">System</th>
                <th className="py-2.5 px-4">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredPairs.map((row) => (
                <tr key={row.pair.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono text-slate-500">
                    {row.pair.id}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900">
                      {row.pair.productName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {row.pair.productSku} · {row.pair.productPack}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">
                    {row.pair.competitorTitle}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                    {Math.round(row.score * 100)}%
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">
                    {row.pair.expectedMatch ? 'Match' : 'No match'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-700">
                    {row.predictedMatch ? 'Match' : 'No match'}
                  </td>
                  <td className="py-2.5 px-4">
                    {row.isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Correct</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Mismatch</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

function rPackSize(rec: PriceRecommendation) {
  return rec.product.packSize;
}

