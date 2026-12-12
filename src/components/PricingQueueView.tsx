import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  Check,
  Download,
  Minus,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { PositionLabel, PriceRecommendation } from '../types/pricing';
import { formatPack } from '../engine/unitParser';
import { PriceRangeBar } from './PriceRangeBar';
import { ProductDetailPanel } from './ProductDetailPanel';

type QueueFilter =
  | 'all'
  | 'needs_action'
  | 'Overpriced'
  | 'Underpriced'
  | 'Competitive'
  | 'Premium Niche'
  | 'accepted';

interface PricingQueueViewProps {
  businessName: string;
  recommendations: PriceRecommendation[];
  minMarginPct: number;
  matchAccuracyPct: number;
  selectedSku: string;
  onSelectSku: (sku: string) => void;
  onChangeMinMargin: (val: number) => void;
  onAccept: (sku: string, price: number) => void;
  onReject: (sku: string) => void;
  onResetStatus: (sku: string) => void;
  onAcceptAllRecommended: () => void;
  onNavigateTab: (tab: 'matches' | 'import' | 'sources') => void;
}

export const PricingQueueView: React.FC<PricingQueueViewProps> = ({
  businessName,
  recommendations,
  minMarginPct,
  matchAccuracyPct,
  selectedSku,
  onSelectSku,
  onChangeMinMargin,
  onAccept,
  onReject,
  onResetStatus,
  onAcceptAllRecommended,
  onNavigateTab,
}) => {
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const summary = useMemo(() => {
    const overpriced = recommendations.filter(
      (r) => r.position.positionLabel === 'Overpriced'
    ).length;
    const underpriced = recommendations.filter(
      (r) => r.position.positionLabel === 'Underpriced'
    ).length;
    const accepted = recommendations.filter((r) => r.status === 'accepted').length;
    const needsAction = recommendations.filter(
      (r) =>
        r.status === 'pending' &&
        (r.position.positionLabel === 'Overpriced' ||
          r.position.positionLabel === 'Underpriced')
    ).length;

    const totalProjectedMarginDelta = recommendations.reduce(
      (acc, r) => acc + r.expectedMonthlyMarginDelta,
      0
    );
    const totalCurrentMargin = recommendations.reduce(
      (acc, r) => acc + r.expectedMonthlyMarginCurrent,
      0
    );
    const guardrailCompliant = recommendations.filter(
      (r) => r.recommendedPrice >= r.guardrailFloorPrice
    ).length;

    return {
      overpriced,
      underpriced,
      accepted,
      needsAction,
      totalProjectedMarginDelta,
      totalCurrentMargin,
      guardrailCompliant,
    };
  }, [recommendations]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recommendations.filter((r) => {
      if (q) {
        const hay = `${r.sku} ${r.product.name} ${r.product.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filter === 'all') return true;
      if (filter === 'accepted') return r.status === 'accepted';
      if (filter === 'needs_action') {
        return (
          r.status === 'pending' &&
          (r.position.positionLabel === 'Overpriced' ||
            r.position.positionLabel === 'Underpriced')
        );
      }
      return r.position.positionLabel === filter;
    });
  }, [recommendations, filter, searchQuery]);

  const selectedRecommendation = useMemo(
    () =>
      filtered.find((r) => r.sku === selectedSku) ?? filtered[0],
    [filtered, selectedSku]
  );

  const handleExportCsv = () => {
    const csvTextCell = (value: string) => {
      const safeValue = /^[\t\r ]*[=+@-]/.test(value) ? `'${value}` : value;
      return `"${safeValue.replace(/"/g, '""')}"`;
    };
    const header = [
      'sku',
      'product_name',
      'pack',
      'cost',
      'current_price',
      'market_median',
      'position',
      'recommended_price',
      'guardrail_floor',
      'projected_margin_delta_inr',
      'status',
      'reason',
    ].join(',');
    const rows = recommendations.map((r) =>
      [
        csvTextCell(r.sku),
        csvTextCell(r.product.name),
        csvTextCell(formatPack(r.product.packSize, r.product.packUnit)),
        r.product.cost,
        r.product.currentPrice,
        r.position.medianMarketPrice,
        csvTextCell(r.position.positionLabel),
        r.recommendedPrice,
        r.guardrailFloorPrice,
        r.expectedMonthlyMarginDelta,
        csvTextCell(r.status),
        csvTextCell(r.reasonSummary),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fileName = businessName.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-') || 'business';
    a.download = `${fileName}-price-pulse.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const renderPositionStatus = (label: PositionLabel) => {
    if (label === 'Overpriced') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700 whitespace-nowrap">
          <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Overpriced</span>
        </span>
      );
    }
    if (label === 'Underpriced') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 whitespace-nowrap">
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Underpriced</span>
        </span>
      );
    }
    if (label === 'Premium Niche') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 whitespace-nowrap">
          <Award className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Premium Niche</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 whitespace-nowrap">
        <Minus className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Competitive</span>
      </span>
    );
  };

  const filterTabs: Array<{ id: QueueFilter; label: string }> = [
    { id: 'all', label: `All (${recommendations.length})` },
    { id: 'needs_action', label: `Needs Action (${summary.needsAction})` },
    { id: 'Overpriced', label: `Overpriced (${summary.overpriced})` },
    { id: 'Underpriced', label: `Underpriced (${summary.underpriced})` },
    { id: 'Premium Niche', label: 'Premium' },
    { id: 'accepted', label: `Accepted (${summary.accepted})` },
  ];

  const projectedGainPct =
    summary.totalCurrentMargin > 0
      ? Math.round(
          (summary.totalProjectedMarginDelta / summary.totalCurrentMargin) * 1000
        ) / 10
      : 0;

  return (
    <div className="space-y-5">
      {/* Workspace Title & Context Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {businessName} · {recommendations.length} active SKUs · 3-month sales &amp; market benchmark
          </p>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 mt-0.5">
            Price Position &amp; Recommendations
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={onAcceptAllRecommended}
            disabled={summary.needsAction === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Accept Flagged ({summary.needsAction})</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary Strip (Full-Width Row) */}
      <section
        aria-label="Key Pricing Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">
            Simulated Gross Margin Impact
          </div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-emerald-700 mt-1">
            {summary.totalProjectedMarginDelta >= 0 ? '+' : ''}₹
            {summary.totalProjectedMarginDelta.toLocaleString('en-IN')}/mo
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Simulated ({projectedGainPct >= 0 ? '+' : ''}
            {projectedGainPct}% vs baseline) · elasticity-adjusted
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Guardrail Compliance</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1 flex items-center gap-2">
            <span>
              {recommendations.length > 0
                ? Math.round(
                    (summary.guardrailCompliant / recommendations.length) * 100
                  )
                : 100}
              %
            </span>
            <ShieldCheck className="w-5 h-5 text-teal-700" aria-hidden="true" />
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.guardrailCompliant}/{recommendations.length} SKUs at or above{' '}
            {minMarginPct}% floor
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pricing Blind Spots Found</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {summary.overpriced + summary.underpriced}{' '}
            <span className="text-sm font-sans font-normal text-slate-500">
              SKUs
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {summary.overpriced} overpriced · {summary.underpriced} underpriced
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Product Match Accuracy</div>
          <div className="text-2xl font-mono font-semibold tabular-nums text-slate-900 mt-1">
            {matchAccuracyPct}%
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('matches')}
            className="text-xs text-teal-700 hover:underline font-medium mt-1"
          >
            View 30 hand-labeled audit pairs →
          </button>
        </div>
      </section>

      {/* Filter, Search & Guardrail Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {filterTabs.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="sku-search" className="sr-only">
              Search SKUs or products
            </label>
            <input
              id="sku-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SKU or product..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="min-margin-select"
              className="text-xs font-medium text-slate-600 whitespace-nowrap"
            >
              Min Margin Guardrail
            </label>
            <select
              id="min-margin-select"
              value={minMarginPct}
              onChange={(e) => onChangeMinMargin(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs font-mono font-medium bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              {!Array.from({ length: 18 }, (_, index) => index * 5).includes(minMarginPct) && (
                <option value={minMarginPct}>{minMarginPct}% (custom)</option>
              )}
              {Array.from({ length: 18 }, (_, index) => index * 5).map((margin) => (
                <option key={margin} value={margin}>{margin}%</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Master-Detail Workspace */}
      {recommendations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h2 className="text-base font-display font-semibold text-slate-900">
            No products in catalogue
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Upload your store&apos;s product CSV or load the 40-SKU GreenLeaf Organics demo dataset to inspect market price positions.
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab('import')}
            className="px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
          >
            Go to Import &amp; Rules
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: High-Density Price Position Table */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No products match your current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                      <th className="py-2.5 px-4">Product</th>
                      <th className="py-2.5 px-3">Position</th>
                      <th className="py-2.5 px-3 text-right">Current</th>
                      <th className="py-2.5 px-3 hidden sm:table-cell">
                        Market Band
                      </th>
                      <th className="py-2.5 px-3 text-right">Recommended</th>
                      <th className="py-2.5 px-4 text-right">Margin Δ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filtered.map((rec) => {
                      const isSelected = selectedRecommendation?.sku === rec.sku;
                      const [m1, , m3] = rec.product.monthlySales;
                      const trendPct =
                        m1 > 0 ? Math.round(((m3 - m1) / m1) * 100) : 0;

                      return (
                        <tr
                          key={rec.sku}
                          onClick={() => {
                            onSelectSku(rec.sku);
                            if (window.innerWidth < 1024) {
                              setMobileDetailOpen(true);
                            }
                          }}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-teal-50/70'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-4 max-w-[220px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectSku(rec.sku);
                                if (window.innerWidth < 1024) {
                                  setMobileDetailOpen(true);
                                }
                              }}
                              className="text-left w-full focus-visible:outline-none focus-visible:underline"
                            >
                              <div className="font-medium text-slate-900 truncate">
                                {rec.product.name}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                                {rec.sku} · {formatPack(rec.product.packSize, rec.product.packUnit)} · Sales {trendPct >= 0 ? '+' : ''}
                                {trendPct}%
                                {rec.status !== 'pending' && (
                                  <>
                                    {' '}
                                    ·{' '}
                                    <span className="text-teal-700 font-semibold">
                                      {rec.status === 'accepted'
                                        ? 'Accepted'
                                        : 'Rejected'}
                                    </span>
                                  </>
                                )}
                              </div>
                            </button>
                          </td>

                          <td className="py-2.5 px-3">
                            {rec.matches.some((match) => match.listing.inStock) ||
                            rec.position.positionLabel === 'Underpriced'
                              ? renderPositionStatus(rec.position.positionLabel)
                              : <span className="text-xs text-slate-500">No market data</span>}
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                            <div>₹{rec.product.currentPrice}</div>
                            <div className="text-[11px] text-slate-500">
                              {rec.currentMarginPct}%
                            </div>
                          </td>

                          <td className="py-2.5 px-3 hidden sm:table-cell">
                            {rec.matches.some((match) => match.listing.inStock) ? (
                              <PriceRangeBar
                                min={rec.position.minMarketPrice}
                                median={rec.position.medianMarketPrice}
                                max={rec.position.maxMarketPrice}
                                currentPrice={rec.product.currentPrice}
                                recommendedPrice={rec.recommendedPrice}
                                compact
                              />
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>

                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="font-semibold text-teal-800">
                              ₹{rec.recommendedPrice}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {rec.recommendedMarginPct}%
                            </div>
                          </td>

                          <td
                            className={`py-2.5 px-4 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                              rec.expectedMonthlyMarginDelta > 0
                                ? 'text-emerald-700'
                                : rec.expectedMonthlyMarginDelta < 0
                                ? 'text-red-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {rec.expectedMonthlyMarginDelta > 0 ? '+' : ''}₹
                            {rec.expectedMonthlyMarginDelta.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right: Sticky Inspector Panel (Desktop) */}
          <div className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
            {selectedRecommendation && (
              <ProductDetailPanel
                recommendation={selectedRecommendation}
                onAccept={onAccept}
                onReject={onReject}
                onResetStatus={onResetStatus}
              />
            )}
          </div>
        </div>
      )}

      {/* Mobile Inspector Overlay */}
      {mobileDetailOpen && selectedRecommendation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedRecommendation.product.name}
          className="fixed inset-0 z-40 lg:hidden bg-slate-900/40 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-white">
            <ProductDetailPanel
              recommendation={selectedRecommendation}
              onAccept={onAccept}
              onReject={onReject}
              onResetStatus={onResetStatus}
              onCloseMobile={() => setMobileDetailOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

