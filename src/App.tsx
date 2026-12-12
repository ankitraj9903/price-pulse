import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEMO_BUSINESS_NAME,
  DEMO_REFERENCE_DATE,
  GREENLEAF_COMPETITOR_LISTINGS,
  GREENLEAF_PRODUCTS,
  LABELED_MATCH_PAIRS,
} from './data/greenleafDemo';
import { evaluateMatchAccuracy } from './engine/matcher';
import {
  generateCompetitorAlerts,
  generateProductRecommendation,
  simulateWhatIf,
} from './engine/recommender';
import type { Product } from './types/pricing';
import { pricePulseApi, type PricePulseState } from './api';
import { TopNav, type NavTab } from './components/TopNav';
import { PricingQueueView } from './components/PricingQueueView';
import { UnitMatchesView } from './components/UnitMatchesView';
import { ImportRulesView } from './components/ImportRulesView';
import { SourcesAlertsView } from './components/SourcesAlertsView';
import { AdvisorDrawer } from './components/AdvisorDrawer';

const initialState: PricePulseState = {
  businessName: DEMO_BUSINESS_NAME,
  products: GREENLEAF_PRODUCTS,
  competitorListings: GREENLEAF_COMPETITOR_LISTINGS,
  minMarginPct: 20,
  alertThresholdPct: 5,
  decisions: {},
};

export default function App() {
  const [state, setState] = useState<PricePulseState>(initialState);
  const [activeTab, setActiveTab] = useState<NavTab>('queue');
  const [selectedSku, setSelectedSku] = useState<string>(
    () => state.products[0]?.sku ?? 'GLO-101'
  );
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const mutationQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let isCurrent = true;
    pricePulseApi.getState()
      .then((nextState) => {
        if (!isCurrent) return;
        setState(nextState);
        setSelectedSku((current) => nextState.products.some((product) => product.sku === current)
          ? current
          : nextState.products[0]?.sku ?? '');
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (isCurrent) setLoadError(error instanceof Error ? error.message : 'Could not connect to the Price Pulse API.');
      })
      .finally(() => {
        if (isCurrent) setLoading(false);
      });
    return () => { isCurrent = false; };
  }, []);

  const persist = (operation: () => Promise<PricePulseState>, onSuccess?: (nextState: PricePulseState) => void) => {
    const task = mutationQueue.current.then(async () => {
      setSaveError('');
      try {
        const nextState = await operation();
        setState(nextState);
        setSelectedSku((current) => nextState.products.some((product) => product.sku === current)
          ? current
          : nextState.products[0]?.sku ?? '');
        onSuccess?.(nextState);
        return true;
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : 'The change could not be saved.');
        return false;
      }
    });
    mutationQueue.current = task.then(() => undefined, () => undefined);
    return task;
  };

  const recommendations = useMemo(() => {
    return state.products.map((product) => {
      const decision = state.decisions[product.sku];
      const rec = generateProductRecommendation(
        product,
        state.competitorListings,
        state.minMarginPct,
        DEMO_REFERENCE_DATE,
        decision?.status ?? 'pending',
        decision?.decidedAt
      );
      if (decision?.status === 'accepted' && typeof decision.acceptedPrice === 'number') {
        const scenario = simulateWhatIf(rec, decision.acceptedPrice);
        if (scenario.belowGuardrail) return { ...rec, status: 'pending' as const, decidedAt: undefined };
        return {
          ...rec,
          recommendedPrice: scenario.testPrice,
          reasonSummary: scenario.testPrice !== rec.recommendedPrice
            ? `Owner accepted the simulated price of ₹${scenario.testPrice}; projected monthly gross-margin change is ${scenario.deltaMarginRupees >= 0 ? '+' : '−'}₹${Math.abs(scenario.deltaMarginRupees).toLocaleString('en-IN')} (simulation).`
            : rec.reasonSummary,
          recommendedMarginPct: scenario.marginPct,
          expectedMonthlyUnitsRecommended: scenario.projectedMonthlyUnits,
          expectedMonthlyRevenueRecommended: scenario.projectedMonthlyRevenue,
          expectedMonthlyMarginRecommended: scenario.projectedMonthlyGrossMargin,
          expectedMonthlyMarginDelta: scenario.deltaMarginRupees,
          expectedMonthlyRevenueDelta: scenario.deltaRevenueRupees,
        };
      }
      return rec;
    });
  }, [state.products, state.competitorListings, state.minMarginPct, state.decisions]);

  const matchReport = useMemo(
    () =>
      evaluateMatchAccuracy(
        LABELED_MATCH_PAIRS,
        GREENLEAF_PRODUCTS,
        GREENLEAF_COMPETITOR_LISTINGS
      ),
    []
  );

  const alerts = useMemo(
    () => generateCompetitorAlerts(recommendations, state.alertThresholdPct),
    [recommendations, state.alertThresholdPct]
  );

  const handleAccept = (sku: string, appliedPrice: number) => {
    const recommendation = recommendations.find((rec) => rec.sku === sku);
    if (
      !recommendation ||
      !Number.isFinite(appliedPrice) ||
      appliedPrice < recommendation.guardrailFloorPrice
    ) return;
    void persist(() => pricePulseApi.saveDecision({
      sku,
      status: 'accepted',
      acceptedPrice: Math.round(appliedPrice),
    }));
  };

  const handleReject = (sku: string) => {
    void persist(() => pricePulseApi.saveDecision({ sku, status: 'rejected' }));
  };

  const handleResetStatus = (sku: string) => {
    void persist(() => pricePulseApi.resetDecision(sku));
  };

  const handleAcceptAllFlagged = () => {
    const decisions = recommendations
      .filter((rec) => rec.status === 'pending' && (
        rec.position.positionLabel === 'Overpriced' || rec.position.positionLabel === 'Underpriced'
      ))
      .map((rec) => ({ sku: rec.sku, status: 'accepted' as const, acceptedPrice: rec.recommendedPrice }));
    if (decisions.length) void persist(() => pricePulseApi.saveDecisions(decisions));
  };

  const handleImportProducts = (products: Product[], nextName?: string) => {
    return persist(
      () => pricePulseApi.importProducts(products, nextName || state.businessName)
    );
  };

  const handleAddProducts = (products: Product[]) => {
    return persist(() => pricePulseApi.addProducts(products));
  };

  const handleResetDemo = () => {
    return persist(() => pricePulseApi.resetDemo(), () => setActiveTab('queue'));
  };

  const handleInspectSkuFromOtherView = (sku: string) => {
    setSelectedSku(sku);
    setActiveTab('queue');
  };

  if (loading) {
    return <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">Connecting to Price Pulse…</div>;
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-900">Price Pulse API is unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{loadError}</p>
          <p className="mt-2 text-xs text-slate-500">Start the app with <code>npm run dev</code> so the API and database run with the UI.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-sm text-white hover:bg-teal-800">Try again</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAdvisor={() => setAdvisorOpen(true)}
      />

      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-xs text-amber-900">
        Demo benchmark: seller names, competitor prices, stock, and dates are synthetic. No live market collection runs; recommendations are projections.
      </div>

      {saveError && <div role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-center text-xs text-red-800">Could not save to the database: {saveError}</div>}

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'queue' && (
          <PricingQueueView
            businessName={state.businessName}
            recommendations={recommendations}
            minMarginPct={state.minMarginPct}
            matchAccuracyPct={matchReport.accuracyPct}
            selectedSku={selectedSku}
            onSelectSku={setSelectedSku}
            onChangeMinMargin={(val) => void persist(() => pricePulseApi.updateSettings({ minMarginPct: val }))}
            onAccept={handleAccept}
            onReject={handleReject}
            onResetStatus={handleResetStatus}
            onAcceptAllRecommended={handleAcceptAllFlagged}
            onNavigateTab={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'matches' && (
          <UnitMatchesView
            matchReport={matchReport}
            recommendations={recommendations}
            onInspectSku={handleInspectSkuFromOtherView}
          />
        )}

        {activeTab === 'import' && (
          <ImportRulesView
            businessName={state.businessName}
            productCount={state.products.length}
            products={state.products}
            minMarginPct={state.minMarginPct}
            alertThresholdPct={state.alertThresholdPct}
            onChangeBusinessName={(name) => void persist(() => pricePulseApi.updateSettings({ businessName: name }))}
            onChangeMinMargin={(val) => void persist(() => pricePulseApi.updateSettings({ minMarginPct: val }))}
            onChangeAlertThreshold={(val) => void persist(() => pricePulseApi.updateSettings({ alertThresholdPct: val }))}
            onImportProducts={handleImportProducts}
            onAddProducts={handleAddProducts}
            onResetDemo={handleResetDemo}
            onOpenAdvisor={() => setAdvisorOpen(true)}
          />
        )}

        {activeTab === 'sources' && (
          <SourcesAlertsView
            alerts={alerts}
            listings={state.competitorListings}
            referenceDateIso={DEMO_REFERENCE_DATE}
            alertThresholdPct={state.alertThresholdPct}
            onInspectSku={handleInspectSkuFromOtherView}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-6">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Price Pulse · Unilateral pricing intelligence for {state.businessName}
          </span>
          <span>
            Synthetic market snapshot · Margin and demand changes are modeled estimates
          </span>
        </div>
      </footer>

      <AdvisorDrawer
        isOpen={advisorOpen}
        onClose={() => setAdvisorOpen(false)}
        businessName={state.businessName}
        minMarginPct={state.minMarginPct}
        recommendations={recommendations}
      />
    </div>
  );
}

