import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { parseCatalogueCsv } from '../engine/recommender';
import type { Product } from '../types/pricing';
import { DEMO_BUSINESS_NAME, SAMPLE_CATALOGUE_CSV } from '../data/greenleafDemo';

interface ImportRulesViewProps {
  businessName: string;
  productCount: number;
  minMarginPct: number;
  alertThresholdPct: number;
  onChangeBusinessName: (name: string) => void;
  onChangeMinMargin: (val: number) => void;
  onChangeAlertThreshold: (val: number) => void;
  onImportProducts: (products: Product[], businessName?: string) => Promise<boolean>;
  onResetDemo: () => Promise<boolean>;
}

export const ImportRulesView: React.FC<ImportRulesViewProps> = ({
  businessName,
  productCount,
  minMarginPct,
  alertThresholdPct,
  onChangeBusinessName,
  onChangeMinMargin,
  onChangeAlertThreshold,
  onImportProducts,
  onResetDemo,
}) => {
  const [csvInput, setCsvInput] = useState(SAMPLE_CATALOGUE_CSV);
  const [storeInput, setStoreInput] = useState(businessName);
  const [errors, setErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  useEffect(() => {
    setStoreInput(businessName);
  }, [businessName]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setCsvInput('');
    setErrors([]);
    setWarnings([]);
    setImportSuccess(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvInput(reader.result);
      } else {
        setErrors(['Could not read this file as text. Choose a UTF-8 CSV file.']);
      }
    };
    reader.onerror = () => setErrors(['Could not read this file. Please choose it again or paste the CSV data.']);
    reader.readAsText(file, 'UTF-8');
    input.value = '';
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportSuccess(null);
    const result = parseCatalogueCsv(csvInput);
    setErrors(result.errors);
    setWarnings(result.warnings);

    if (result.errors.length === 0 && result.products.length > 0) {
      const imported = await onImportProducts(result.products, storeInput.trim() || businessName);
      if (imported) {
        setImportSuccess(
          `Imported ${result.products.length} products and recalculated price positions & guardrails.`
        );
      }
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([SAMPLE_CATALOGUE_CSV], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'price-pulse-catalogue-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Catalogue Import &amp; Profit Guardrails · Active Store: {businessName} ({productCount} SKUs)
          </p>
          <h1 className="text-2xl font-display font-bold tracking-tight text-slate-900 mt-0.5">
            Import Business Data &amp; Pricing Rules
          </h1>
        </div>

        <button
          type="button"
          onClick={async () => {
            const reset = await onResetDemo();
            if (!reset) return;
            setStoreInput(DEMO_BUSINESS_NAME);
            setErrors([]);
            setWarnings([]);
            setImportSuccess('Restored 40-SKU GreenLeaf Organics demo catalogue.');
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load GreenLeaf 40-SKU Demo</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: CSV Upload & Validation */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-900">
                Upload Product Catalogue &amp; 3-Month Sales CSV
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Required columns: sku, name, cost, current_price, stock, pack_size, pack_unit. Optional: sales_m1, sales_m2, sales_m3, category, is_premium.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Your catalogue, settings and decisions are saved to the local SQLite database. Competitor comparisons use the synthetic demo benchmark.
              </p>
            </div>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sample CSV</span>
            </button>
          </div>

          <form onSubmit={handleImportSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="store-name-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Store / Brand Name
                </label>
                <input
                  id="store-name-input"
                  type="text"
                  value={storeInput}
                  onChange={(e) => setStoreInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div>
                <label
                  htmlFor="csv-file-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Choose CSV File
                </label>
                <input
                  id="csv-file-input"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-slate-300 file:text-xs file:font-medium file:bg-slate-50 file:text-slate-700 hover:file:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="csv-textarea"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Or Paste CSV Data
              </label>
              <textarea
                id="csv-textarea"
                rows={8}
                wrap="off"
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono whitespace-pre overflow-x-auto bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            {errors.length > 0 && (
              <div
                role="alert"
                className="p-3.5 bg-red-50 border border-red-200 rounded-lg space-y-1 text-xs text-red-800"
              >
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Import blocked — fix the following CSV issues:</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {warnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                {warnings.join(' ')}
              </div>
            )}

            {importSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{importSuccess}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Validate &amp; Import Catalogue</span>
              </button>
            </div>
          </form>
        </section>

        {/* Right: Guardrails & Alert Threshold Controls */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Hard Guardrails &amp; Alert Rules</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes immediately recalculate recommendations across all {productCount} products.
            </p>
          </div>

          <div className="space-y-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="rule-min-margin"
                  className="text-sm font-medium text-slate-900"
                >
                  Minimum Gross Margin Floor
                </label>
                <span className="text-sm font-mono font-semibold tabular-nums text-teal-800">
                  {minMarginPct}%
                </span>
              </div>
              <input
                id="rule-min-margin"
                type="range"
                min={0}
                max={85}
                step={1}
                value={minMarginPct}
                onChange={(e) => onChangeMinMargin(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
              <p className="text-xs text-slate-600">
                Formula: Floor Price = Cost ÷ (1 − {minMarginPct}%). Price Pulse will never recommend a price below this floor.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="rule-alert-threshold"
                  className="text-sm font-medium text-slate-900"
                >
                  Competitor Price Alert Threshold
                </label>
                <span className="text-sm font-mono font-semibold tabular-nums text-slate-900">
                  ±{alertThresholdPct}%
                </span>
              </div>
              <input
                id="rule-alert-threshold"
                type="range"
                min={3}
                max={20}
                step={1}
                value={alertThresholdPct}
                onChange={(e) => onChangeAlertThreshold(Number(e.target.value))}
                className="w-full accent-teal-700 cursor-pointer"
              />
              <p className="text-xs text-slate-600">
                Triggers an alert whenever a matched competitor changes price by {alertThresholdPct}% or more, or goes out of stock.
              </p>
            </div>

            <div className="border-t border-slate-200 pt-4 space-y-2 text-xs text-slate-600">
              <div className="font-medium text-slate-900">
                Active Store Name Override
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Update store name"
                  value={storeInput}
                  onChange={(e) => setStoreInput(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => onChangeBusinessName(storeInput.trim() || businessName)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Save Name
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

