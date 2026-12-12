import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Check,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PriceRecommendation } from '../types/pricing';
import { simulateWhatIf } from '../engine/recommender';
import { computeStandardUnitPrice, formatPack } from '../engine/unitParser';
import { PriceRangeBar } from './PriceRangeBar';

interface ProductDetailPanelProps {
  recommendation: PriceRecommendation;
  onAccept: (sku: string, appliedPrice: number) => void;
  onReject: (sku: string) => void;
  onResetStatus: (sku: string) => void;
  onCloseMobile?: () => void;
}

export const ProductDetailPanel: React.FC<ProductDetailPanelProps> = ({
  recommendation: rec,
  onAccept,
  onReject,
  onResetStatus,
  onCloseMobile,
}) => {
  const [testPrice, setTestPrice] = useState<number>(rec.recommendedPrice);

  useEffect(() => {
    setTestPrice(rec.recommendedPrice);
  }, [rec.sku, rec.recommendedPrice]);

  const sliderMin = Math.max(10, Math.floor(rec.product.cost * 0.9));
  const sliderMax = Math.max(
    rec.position.maxMarketPrice + 80,
    Math.ceil(rec.product.currentPrice * 1.35)
  );

  const whatIf = useMemo(
    () => simulateWhatIf(rec, testPrice),
    [rec, testPrice]
  );

  const yourUnit = computeStandardUnitPrice(
    rec.product.currentPrice,
    rec.product.packSize,
    rec.product.packUnit
  );

  const [m1, m2, m3] = rec.product.monthlySales;
  const salesTrendPct = m1 > 0 ? Math.round(((m3 - m1) / m1) * 100) : 0;
  const hasAvailableMarket = rec.matches.some((match) => match.listing.inStock);

  return (
    <aside
      aria-label={`Pricing details for ${rec.product.name}`}
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span>{rec.sku}</span>
            <span aria-hidden="true">·</span>
            <span>{rec.product.category}</span>
            <span aria-hidden="true">·</span>
            <span>{formatPack(rec.product.packSize, rec.product.packUnit)}</span>
            <span aria-hidden="true">·</span>
            <span>Stock {rec.product.stock}</span>
          </div>
          <h2 className="text-base font-display font-semibold text-slate-900 mt-1">
            {rec.product.name}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            3-mo sales: {m1} → {m2} → {m3} units/mo (
            <span
              className={
                salesTrendPct < 0
                  ? 'text-red-700 font-medium'
                  : salesTrendPct > 0
                  ? 'text-emerald-700 font-medium'
                  : 'text-slate-600'
              }
            >
              {salesTrendPct >= 0 ? '+' : ''}
              {salesTrendPct}%
            </span>
            ) · Unit price ₹{yourUnit.unitPrice}/{yourUnit.label}
          </p>
        </div>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close product details"
            className="lg:hidden p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Price Comparison & Reason */}
      <div className="px-5 py-4 space-y-4 border-b border-slate-200">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <div className="text-xs text-slate-500">Current Price</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              ₹{rec.product.currentPrice}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500">
              {rec.currentMarginPct}% margin
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Recommended</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-teal-700 mt-0.5 flex items-center gap-1">
              <span>₹{rec.recommendedPrice}</span>
              {rec.recommendedPrice > rec.product.currentPrice && (
                <ArrowUpRight className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              )}
              {rec.recommendedPrice < rec.product.currentPrice && (
                <ArrowDownRight className="w-4 h-4 text-amber-600" aria-hidden="true" />
              )}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-600">
              {rec.recommendedMarginPct}% margin
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500">Guardrail Floor</div>
            <div className="text-lg font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              ₹{rec.guardrailFloorPrice}
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500">
              Cost ₹{rec.product.cost} · Min {rec.minMarginPct}%
            </div>
          </div>
        </div>

        {/* Market Range Bar */}
        <div className="pt-1">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-slate-700">
              {hasAvailableMarket
                ? `Market Position: ${rec.position.positionLabel}`
                : 'Market Position: No available listing'}
            </span>
            {hasAvailableMarket && (
              <span className="font-mono tabular-nums text-slate-500">
                {rec.position.yourPriceVsMedianPct >= 0 ? '+' : ''}
                {rec.position.yourPriceVsMedianPct}% vs median
              </span>
            )}
          </div>
          {hasAvailableMarket ? (
            <PriceRangeBar
              min={rec.position.minMarketPrice}
              median={rec.position.medianMarketPrice}
              max={rec.position.maxMarketPrice}
              currentPrice={rec.product.currentPrice}
              recommendedPrice={rec.recommendedPrice}
            />
          ) : (
            <p className="text-xs text-slate-500">
              No in-stock comparable market price is available, so this recommendation does not use a market median.
            </p>
          )}
        </div>

        {/* Plain-language Reason & Positioning */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2">
          <p className="text-sm text-slate-800 leading-relaxed">
            {rec.reasonSummary}
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            <span className="font-medium text-slate-700">Positioning: </span>
            {rec.positioningAdvice}
          </p>
          {rec.product.demandSignal && (
            <p className="text-xs text-teal-800 font-medium">
              Demand Signal: {rec.product.demandSignal} (+
              {rec.product.demandBoostPct ?? 0}% expected volume lift)
            </p>
          )}
        </div>

        {/* Guardrail assurance */}
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>
              Guardrail active: never below ₹{rec.guardrailFloorPrice} ({rec.minMarginPct}% min margin)
            </span>
          </span>
          {rec.status !== 'pending' && (
            <span className="font-medium text-slate-900">
              Status: {rec.status === 'accepted' ? 'Accepted' : 'Rejected'}
            </span>
          )}
        </div>

        {/* Decision Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onAccept(rec.sku, rec.recommendedPrice)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Accept ₹{rec.recommendedPrice}</span>
          </button>

          <button
            type="button"
            onClick={() => onReject(rec.sku)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reject</span>
          </button>

          {rec.status !== 'pending' && (
            <button
              type="button"
              onClick={() => onResetStatus(rec.sku)}
              aria-label={`Reset status for ${rec.product.name}`}
              className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive What-If Simulator */}
      <div className="px-5 py-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-900">
              What-If Price Simulator
            </h3>
            <p className="text-xs text-slate-500">
              Simulated projection · Elasticity {rec.estimatedElasticity}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <label htmlFor={`whatif-input-${rec.sku}`} className="sr-only">
              Test price in rupees
            </label>
            <span className="text-xs text-slate-500">₹</span>
            <input
              id={`whatif-input-${rec.sku}`}
              type="number"
              min={sliderMin}
              max={sliderMax}
              value={testPrice}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (Number.isFinite(val) && val > 0) setTestPrice(val);
              }}
              className="w-20 px-2 py-1 text-right text-sm font-mono font-semibold tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`whatif-slider-${rec.sku}`} className="sr-only">
            Slide to simulate price change
          </label>
          <input
            id={`whatif-slider-${rec.sku}`}
            type="range"
            min={sliderMin}
            max={sliderMax}
            value={Math.min(sliderMax, Math.max(sliderMin, testPrice))}
            onChange={(e) => setTestPrice(Number(e.target.value))}
            className="w-full accent-teal-700 cursor-pointer"
          />
          <div className="flex items-center justify-between gap-1.5 mt-1.5">
            <button
              type="button"
              onClick={() =>
                setTestPrice(Math.round(rec.product.currentPrice * 0.95))
              }
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
            >
              -5%
            </button>
            <button
              type="button"
              onClick={() => setTestPrice(rec.position.medianMarketPrice)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
            >
              Median ₹{rec.position.medianMarketPrice}
            </button>
            <button
              type="button"
              onClick={() => setTestPrice(rec.recommendedPrice)}
              className="px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded transition-colors"
            >
              Rec ₹{rec.recommendedPrice}
            </button>
            <button
              type="button"
              onClick={() =>
                setTestPrice(Math.round(rec.product.currentPrice * 1.05))
              }
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
            >
              +5%
            </button>
          </div>
        </div>

        {whatIf.belowGuardrail && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Blocked by guardrail: ₹{whatIf.testPrice} yields {whatIf.marginPct}% margin, below your {rec.minMarginPct}% minimum (floor ₹{rec.guardrailFloorPrice}).
            </span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-slate-500">Proj. Units/mo</div>
            <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              {whatIf.projectedMonthlyUnits}
              <span className="text-[11px] font-normal text-slate-500 ml-1">
                ({whatIf.deltaUnits >= 0 ? '+' : ''}
                {whatIf.deltaUnits})
              </span>
            </div>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-slate-500">Proj. Revenue</div>
            <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
              ₹{whatIf.projectedMonthlyRevenue.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
            <div className="text-slate-500">Margin Impact</div>
            <div
              className={`font-mono font-semibold tabular-nums mt-0.5 ${
                whatIf.deltaMarginRupees >= 0
                  ? 'text-emerald-700'
                  : 'text-red-700'
              }`}
            >
              {whatIf.deltaMarginRupees >= 0 ? '+' : ''}₹
              {whatIf.deltaMarginRupees.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {testPrice !== rec.recommendedPrice && !whatIf.belowGuardrail && (
          <button
            type="button"
            onClick={() => onAccept(rec.sku, testPrice)}
            className="w-full py-2 px-3 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
          >
            Apply Simulated Price ₹{testPrice}
          </button>
        )}
      </div>

      {/* Matched Competitor Listings with Provenance & Unit Normalization */}
      <div className="px-5 py-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-display font-semibold text-slate-900">
            Matched Market Listings ({rec.matches.length})
          </h3>
          {rec.staleMatchesCount > 0 && (
            <span className="text-xs text-amber-700 font-medium">
              {rec.staleMatchesCount} stale (&gt;14d)
            </span>
          )}
        </div>

        {rec.matches.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            No comparable competitor listings matched yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
            {rec.matches.map((m) => (
              <div key={m.listing.id} className="p-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 truncate">
                      {m.listing.competitorName}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {m.listing.title}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                      ₹{m.equivalentPackPrice}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500">
                      for {formatPack(rec.product.packSize, rec.product.packUnit)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-slate-500 pt-1">
                  <span className="font-mono tabular-nums">
                    Listed ₹{m.listing.price} / {formatPack(m.listing.packSize, m.listing.packUnit)} (₹{m.competitorUnitPrice}/{m.unitDisplayLabel})
                  </span>
                  <span className="font-mono">
                    Match {Math.round(m.matchScore * 100)}%
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                  <span>{m.listing.sourceName}</span>
                  <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                    Snapshot {m.listing.fetchedAt}
                  </span>
                  {m.isStale && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-700 font-medium">
                        Stale ({m.daysOld}d old)
                      </span>
                    </>
                  )}
                  {!m.listing.inStock && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-red-700 font-medium">Out of stock</span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};

