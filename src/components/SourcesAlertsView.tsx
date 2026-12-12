import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  FileCheck,
  ShieldAlert,
} from 'lucide-react';
import type { CompetitorListing, PriceAlert } from '../types/pricing';
import { daysBetweenIso, STALE_DAYS_THRESHOLD } from '../engine/matcher';

interface SourcesAlertsViewProps {
  alerts: PriceAlert[];
  listings: CompetitorListing[];
  referenceDateIso: string;
  alertThresholdPct: number;
  onInspectSku: (sku: string) => void;
}

export const SourcesAlertsView: React.FC<SourcesAlertsViewProps> = ({
  alerts,
  listings,
  referenceDateIso,
  alertThresholdPct,
  onInspectSku,
}) => {
  const sourceSummary = useMemo(() => {
    const groups = new Map<
      string,
      {
        sourceName: string;
        sourceType: string;
        count: number;
        staleCount: number;
        latestDate: string;
      }
    >();

    for (const l of listings) {
      const days = daysBetweenIso(l.fetchedAt, referenceDateIso);
      const isStale = days > STALE_DAYS_THRESHOLD;
      const existing = groups.get(l.sourceName);
      if (!existing) {
        groups.set(l.sourceName, {
          sourceName: l.sourceName,
          sourceType: l.sourceType,
          count: 1,
          staleCount: isStale ? 1 : 0,
          latestDate: l.fetchedAt,
        });
      } else {
        existing.count++;
        if (isStale) existing.staleCount++;
        if (l.fetchedAt > existing.latestDate) existing.latestDate = l.fetchedAt;
      }
    }
    return Array.from(groups.values());
  }, [listings, referenceDateIso]);

  const describeCompliance = (sourceType: string) => {
    switch (sourceType) {
      case 'official_api':
        return 'Check provider terms and API authorization before connecting.';
      case 'open_dataset':
        return 'Verify that the dataset license permits the intended use.';
      case 'robots_allowed_public':
        return 'Check robots.txt and site terms; use a polite request rate.';
      default:
        return 'Synthetic demo fixture · no external site was accessed.';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-slate-500">
          Demo Data, Freshness Audit &amp; Market Signals
        </p>
        <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 mt-0.5">
          Market Sources, Alerts &amp; Economics
        </h1>
      </div>

      {/* Competitor Alerts */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Simulated Competitor Price &amp; Stockout Alerts (±{alertThresholdPct}% threshold)</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Simulated signals from the bundled benchmark. Click a SKU to review the projected impact.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {alerts.length} alerts
          </span>
        </div>

        {alerts.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No competitor moves exceed ±{alertThresholdPct}% right now.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {alert.alertType === 'drop' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
                        <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Rival Drop {alert.pctChange}%</span>
                      </span>
                    )}
                    {alert.alertType === 'hike' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Rival Hike +{alert.pctChange}%</span>
                      </span>
                    )}
                    {alert.alertType === 'stockout' && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                        <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Competitor Stockout</span>
                      </span>
                    )}
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-medium text-slate-900">
                      {alert.competitorName}
                    </span>
                  </div>

                  <div className="text-sm font-medium text-slate-900 mt-0.5">
                    {alert.productName}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {alert.sku} · Source: {alert.sourceName} · Snapshot {alert.fetchedAt}
                    {alert.isStale && (
                      <span className="text-amber-700 font-medium"> · Stale ({alert.daysOld}d old)</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  {alert.alertType !== 'stockout' && (
                    <div className="text-right font-mono tabular-nums text-xs">
                      <span className="text-slate-400 line-through mr-1.5">
                        ₹{alert.oldPrice}
                      </span>
                      <span className="font-semibold text-slate-900">
                        ₹{alert.newPrice}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onInspectSku(alert.sku)}
                    className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg whitespace-nowrap"
                  >
                    Inspect SKU
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Source Labels & Freshness Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-display font-semibold text-slate-900 flex items-center gap-2">
            <FileCheck className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>Source Labels &amp; Freshness Policy</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            This screen uses fictional sellers, prices, and snapshot dates. A real data connection must record its source and observation date, verify access terms, and mark data older than 14 days stale. Stale listings are down-weighted (0.35×) in the market median.
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Freshness is evaluated as of {referenceDateIso}.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-500">
                <th className="py-2.5 px-5">Source Name</th>
                <th className="py-2.5 px-4">Access &amp; Legal Compliance</th>
                <th className="py-2.5 px-4 text-right">Listings</th>
                <th className="py-2.5 px-4">Latest Snapshot Date</th>
                <th className="py-2.5 px-5">Freshness Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {sourceSummary.map((src) => (
                <tr key={src.sourceName} className="hover:bg-slate-50">
                  <td className="py-3 px-5 font-medium text-slate-900">
                    {src.sourceName}
                  </td>
                  <td className="py-3 px-4 text-slate-600">
                    {describeCompliance(src.sourceType)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {src.count}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                    {src.latestDate}
                  </td>
                  <td className="py-3 px-5">
                    {src.staleCount > 0 ? (
                      <span className="text-amber-700 font-medium">
                        {src.staleCount} stale (&gt;14d) flagged
                      </span>
                    ) : (
                      <span className="text-emerald-700 font-medium">
                        All fresh (≤14d)
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Simulation Assumptions & SMB Business Model */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-sm font-display font-semibold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>Simulation Assumptions &amp; Honesty Disclosure</span>
          </h3>
          <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
            <li>
              Projected gross margin changes are <strong>simulations</strong>, not guaranteed outcomes.
            </li>
            <li>
              Volume projections use an illustrative constant-elasticity model: category baselines range from −1.15 to −1.45, while owner-marked premium items use −0.65; 3-month sales trends adjust these values.
            </li>
            <li>
              Owner-configured Minimum Margin Guardrails are strictly enforced on 100% of recommendations before any elasticity gain is calculated.
            </li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <h3 className="text-sm font-display font-semibold text-slate-900">
            SaaS Unit Economics (₹5 Lakh/mo SMB Target)
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs pt-1">
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-slate-500">Beachhead Segment</div>
              <div className="font-medium text-slate-900 mt-0.5">
                D2C &amp; Specialty Online Brands (40–200 SKUs)
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-slate-500">Proposed Monthly Price</div>
              <div className="font-mono font-semibold tabular-nums text-teal-800 mt-0.5">
                ₹1,499 / mo (0.3% of ₹5L rev)
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-slate-500">Modeled Data Cost / Customer</div>
              <div className="font-mono font-semibold tabular-nums text-slate-900 mt-0.5">
                ~₹180 / mo · estimate, not a vendor quote
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Leaves ~₹1,319 (~88% of the plan) before other operating costs
              </div>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="text-slate-500">Week-1 Time to Value</div>
              <div className="font-medium text-slate-900 mt-0.5">
                Under 3 min to first recommendation after CSV upload (target)
              </div>
            </div>
          </div>
        </div>
        <p className="lg:col-span-2 text-[11px] text-slate-500 -mt-3">
          Pricing and data-cost figures are planning assumptions for a pitch, not observed customer or supplier results.
        </p>
      </section>
    </div>
  );
};

