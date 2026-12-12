import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Plus,
  PackagePlus,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { parseCatalogueCsv } from '../engine/recommender';
import type { Product } from '../types/pricing';
import { DEMO_BUSINESS_NAME } from '../data/greenleafDemo';

interface ImportRulesViewProps {
  businessName: string;
  productCount: number;
  products: Product[];
  minMarginPct: number;
  alertThresholdPct: number;
  onChangeBusinessName: (name: string) => void;
  onChangeMinMargin: (val: number) => void;
  onChangeAlertThreshold: (val: number) => void;
  onImportProducts: (products: Product[], businessName?: string) => Promise<boolean>;
  onAddProducts: (products: Product[]) => Promise<boolean>;
  onResetDemo: () => Promise<boolean>;
  onOpenAdvisor: () => void;
}

const CATALOGUE_TEMPLATE_CSV = 'sku,name,cost,current_price,stock,pack_size,pack_unit\n';

interface ProductFormValues {
  sku: string;
  name: string;
  cost: string;
  currentPrice: string;
  stock: string;
  packSize: string;
  packUnit: Product['packUnit'];
  category: string;
  salesM1: string;
  salesM2: string;
  salesM3: string;
}

function nextSku(products: Product[]) {
  const existing = new Set(products.map((product) => product.sku.toLocaleLowerCase()));
  for (let number = 1; number < 100_000; number += 1) {
    const sku = `SKU-${String(number).padStart(3, '0')}`;
    if (!existing.has(sku.toLocaleLowerCase())) return sku;
  }
  return `SKU-${Date.now()}`;
}

function blankProductForm(products: Product[]): ProductFormValues {
  return {
    sku: nextSku(products),
    name: '',
    cost: '',
    currentPrice: '',
    stock: '0',
    packSize: '1',
    packUnit: 'pcs',
    category: '',
    salesM1: '0',
    salesM2: '0',
    salesM3: '0',
  };
}

export const ImportRulesView: React.FC<ImportRulesViewProps> = ({
  businessName,
  productCount,
  products,
  minMarginPct,
  alertThresholdPct,
  onChangeBusinessName,
  onChangeMinMargin,
  onChangeAlertThreshold,
  onImportProducts,
  onAddProducts,
  onResetDemo,
  onOpenAdvisor,
}) => {
  const [csvInput, setCsvInput] = useState('');
  const [storeInput, setStoreInput] = useState(businessName);
  const [errors, setErrors] = useState<string[]>([]);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [sourceFileName, setSourceFileName] = useState('');
  const [productForm, setProductForm] = useState<ProductFormValues>(() => blankProductForm(products));
  const [addProductError, setAddProductError] = useState('');
  const [addProductSuccess, setAddProductSuccess] = useState('');
  const [isAddingProduct, setIsAddingProduct] = useState(false);
  const parsedCsv = useMemo(() => parseCatalogueCsv(csvInput), [csvInput]);

  useEffect(() => {
    setStoreInput(businessName);
  }, [businessName]);

  const readCsvFile = (file?: File) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setErrors(['Choose a .csv file. In Excel, use Save As and select CSV UTF-8.']);
      setSourceFileName('');
      return;
    }
    setCsvInput('');
    setErrors([]);
    setImportSuccess(null);
    setSourceFileName(file.name);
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
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    readCsvFile(input.files?.[0]);
    input.value = '';
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportSuccess(null);
    const result = parsedCsv;
    setErrors(result.errors);

    if (result.errors.length === 0 && result.products.length > 0) {
      const imported = await onImportProducts(result.products, storeInput.trim() || businessName);
      if (imported) {
        setImportSuccess(
          `Imported ${result.products.length} products. Open Pricing Queue to review the updated recommendations.`
        );
      }
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddProductError('');
    setAddProductSuccess('');
    const sku = productForm.sku.trim();
    if (products.some((product) => product.sku.toLocaleLowerCase() === sku.toLocaleLowerCase())) {
      setAddProductError(`Product code ${sku} is already in your catalogue. Change it to a unique code.`);
      return;
    }
    const cost = Number(productForm.cost);
    const currentPrice = Number(productForm.currentPrice);
    const stock = Number(productForm.stock);
    const packSize = Number(productForm.packSize);
    const sales = [productForm.salesM1, productForm.salesM2, productForm.salesM3].map(Number);
    if (!productForm.name.trim()) return setAddProductError('Enter a product name.');
    if (!Number.isFinite(cost) || cost <= 0) return setAddProductError('Enter what you paid for one item as a number greater than zero.');
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) return setAddProductError('Enter the selling price as a number greater than zero.');
    if (!Number.isInteger(stock) || stock < 0) return setAddProductError('Stock must be a whole number, such as 12.');
    if (!Number.isFinite(packSize) || packSize <= 0) return setAddProductError('Enter the pack size as a number greater than zero.');
    if (sales.some((value) => !Number.isInteger(value) || value < 0)) return setAddProductError('Monthly sales must be whole numbers zero or higher.');

    const product: Product = {
      sku,
      name: productForm.name.trim(),
      category: productForm.category.trim(),
      brand: '',
      cost,
      currentPrice,
      stock,
      packSize,
      packUnit: productForm.packUnit,
      monthlySales: sales as [number, number, number],
      isPremiumPositioning: false,
    };
    setIsAddingProduct(true);
    const saved = await onAddProducts([product]);
    setIsAddingProduct(false);
    if (!saved) return;
    setProductForm(blankProductForm([...products, product]));
    setAddProductSuccess(`${product.name} was added. Your pricing recommendations are updated.`);
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([CATALOGUE_TEMPLATE_CSV], {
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
            setCsvInput('');
            setSourceFileName('');
            setImportSuccess('Restored 40-SKU GreenLeaf Organics demo catalogue.');
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Load GreenLeaf 40-SKU Demo</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: simple product entry plus optional bulk CSV import */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-800">Easy product entry</p>
              <h2 className="text-base font-display font-semibold text-slate-900 mt-1">Add a product here</h2>
              <p className="text-xs text-slate-600 mt-1">No file or spreadsheet needed. We make a product code for you; just fill in the details you know.</p>
            </div>
          </div>

          <form onSubmit={handleAddProduct} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-700">
                Product name
                <input required maxLength={240} value={productForm.name} onChange={(e) => setProductForm((form) => ({ ...form, name: e.target.value }))} placeholder="e.g. Basmati rice" className="mt-1 w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Product code <span className="font-normal text-slate-500">(made for you; can change)</span>
                <input required maxLength={80} value={productForm.sku} onChange={(e) => setProductForm((form) => ({ ...form, sku: e.target.value }))} className="mt-1 w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                What you paid for one item (₹)
                <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={productForm.cost} onChange={(e) => setProductForm((form) => ({ ...form, cost: e.target.value }))} placeholder="e.g. 80" className="mt-1 w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Your selling price (₹)
                <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={productForm.currentPrice} onChange={(e) => setProductForm((form) => ({ ...form, currentPrice: e.target.value }))} placeholder="e.g. 120" className="mt-1 w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                How many are in stock?
                <input required type="number" min="0" step="1" inputMode="numeric" value={productForm.stock} onChange={(e) => setProductForm((form) => ({ ...form, stock: e.target.value }))} placeholder="e.g. 25" className="mt-1 w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
              </label>
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <label className="block text-xs font-medium text-slate-700">
                  Pack size
                  <input required type="number" min="0.01" step="0.01" inputMode="decimal" value={productForm.packSize} onChange={(e) => setProductForm((form) => ({ ...form, packSize: e.target.value }))} placeholder="e.g. 500" className="mt-1 w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
                </label>
                <label className="block text-xs font-medium text-slate-700">
                  Unit
                  <select value={productForm.packUnit} onChange={(e) => setProductForm((form) => ({ ...form, packUnit: e.target.value as Product['packUnit'] }))} className="mt-1 w-full px-2 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700">
                    <option value="g">grams (g)</option>
                    <option value="kg">kilograms (kg)</option>
                    <option value="ml">millilitres (ml)</option>
                    <option value="l">litres (l)</option>
                    <option value="pcs">pieces</option>
                  </select>
                </label>
              </div>
            </div>

            <details className="rounded-lg border border-slate-200 px-3 py-2">
              <summary className="cursor-pointer text-xs font-medium text-slate-700">Add optional details (category and recent sales)</summary>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700">
                  Category (optional)
                  <input maxLength={100} value={productForm.category} onChange={(e) => setProductForm((form) => ({ ...form, category: e.target.value }))} placeholder="e.g. Grocery" className="mt-1 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
                </label>
                <div className="sm:col-span-2">
                  <p className="text-xs font-medium text-slate-700">Units sold in each of the last 3 months (optional)</p>
                  <div className="grid grid-cols-3 gap-2 mt-1">
                    {(['salesM1', 'salesM2', 'salesM3'] as const).map((field, index) => (
                      <label key={field} className="block text-[11px] text-slate-600">
                        Month {index + 1} ago
                        <input type="number" min="0" step="1" inputMode="numeric" value={productForm[field]} onChange={(e) => setProductForm((form) => ({ ...form, [field]: e.target.value }))} className="mt-1 w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700" />
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </details>

            {addProductError && <p role="alert" className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">{addProductError}</p>}
            {addProductSuccess && <p role="status" className="p-3 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />{addProductSuccess}</p>}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <p className="text-[11px] leading-relaxed text-slate-500">Prices are per pack. Your minimum-margin rule still protects every recommendation.</p>
              <button type="submit" disabled={isAddingProduct || !productForm.name.trim() || !productForm.cost || !productForm.currentPrice} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap">
                <Plus className="w-4 h-4" aria-hidden="true" />
                {isAddingProduct ? 'Saving product…' : 'Save product'}
              </button>
            </div>
          </form>

          <details className="rounded-xl border border-slate-200">
            <summary className="cursor-pointer list-none px-4 py-3 flex items-center justify-between gap-3 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-xl">
              <span>Have a product list already? Upload a CSV instead</span>
              <span className="text-xs text-slate-500">Optional</span>
            </summary>
            <div className="p-4 pt-1 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">For many products at once</p>
                  <p className="text-xs text-slate-600 mt-1 max-w-xl">CSV files are optional. You do not need one to add a product above.</p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-100 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download CSV template</span>
                </button>
              </div>

          <form onSubmit={handleImportSubmit} className="space-y-4">
            <div>
              <div>
                <label
                  htmlFor="store-name-input"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Your store name
                </label>
                <input
                  id="store-name-input"
                  type="text"
                  value={storeInput}
                  onChange={(e) => setStoreInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
            </div>

            <label
              htmlFor="csv-file-input"
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                readCsvFile(e.dataTransfer.files?.[0]);
              }}
              className={`block cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-colors ${isDragging ? 'border-teal-600 bg-teal-50' : 'border-slate-300 bg-slate-50 hover:border-teal-500 hover:bg-teal-50/50'}`}
            >
              <input
                id="csv-file-input"
                type="file"
                accept=".csv,text/csv"
                onChange={handleFileUpload}
                className="sr-only"
              />
              <Upload className="w-5 h-5 mx-auto text-teal-700" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-800 mt-2">
                {sourceFileName ? `Selected: ${sourceFileName}` : 'Step 2 · Choose a CSV file or drag it here'}
              </p>
              <p className="text-xs text-slate-500 mt-1">CSV files only · Export your catalogue from your shop or inventory system</p>
              <span className="inline-flex items-center mt-3 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium text-slate-700">Browse files</span>
            </label>

            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs font-semibold text-slate-800">Required columns</p>
              <p className="mt-1 text-xs font-mono text-slate-600 break-words">sku, name, cost, current_price, stock, pack_size, pack_unit</p>
              <p className="mt-1 text-[11px] text-slate-600">Example: your SKU · product name · what you paid · your selling price · units in stock · pack size · pack unit</p>
              <p className="mt-1 text-[11px] text-slate-500">Optional: sales_m1, sales_m2, sales_m3, category, is_premium. Pack units: g, kg, ml, l, pcs.</p>
            </div>

            {(csvInput.trim() || errors.length > 0) && (
              <div
                role={errors.length > 0 || parsedCsv.errors.length > 0 ? 'alert' : 'status'}
                className={`rounded-lg border p-3 space-y-1 text-xs ${errors.length > 0 || parsedCsv.errors.length > 0 ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}
              >
                {errors.length > 0 || parsedCsv.errors.length > 0 ? (
                  <>
                    <p className="font-semibold">Please fix these CSV issues:</p>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {(errors.length > 0 ? errors : parsedCsv.errors).slice(0, 5).map((err, i) => <li key={i}>{err}</li>)}
                    </ul>
                  </>
                ) : (
                  <>
                    <p className="font-semibold">Looks good — {parsedCsv.products.length} products found.</p>
                    <p>Preview: {parsedCsv.products.slice(0, 3).map((product) => `${product.name} (₹${product.currentPrice})`).join(' · ')}{parsedCsv.products.length > 3 ? ' · …' : ''}</p>
                    {parsedCsv.warnings.length > 0 && <p className="text-amber-800">{parsedCsv.warnings.join(' ')}</p>}
                  </>
                )}
              </div>
            )}

            <details className="rounded-lg border border-slate-200 px-3 py-2">
              <summary className="cursor-pointer text-xs font-medium text-slate-700">Advanced: paste CSV text instead</summary>
              <label htmlFor="csv-textarea" className="block text-xs text-slate-500 mt-3 mb-1">
                Paste the header row and product rows here.
              </label>
              <textarea
                id="csv-textarea"
                rows={6}
                wrap="off"
                value={csvInput}
                onChange={(e) => {
                  setCsvInput(e.target.value);
                  setSourceFileName('');
                  setErrors([]);
                  setImportSuccess(null);
                }}
                className="w-full px-3 py-2 text-xs font-mono whitespace-pre overflow-x-auto bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </details>

            {importSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{importSuccess}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <p className="text-[11px] text-amber-800">Importing replaces the current product list. Keep every product you want to retain in your file.</p>
                <button type="button" onClick={onOpenAdvisor} className="text-xs font-medium text-teal-800 hover:text-teal-950 underline underline-offset-2">
                  Need help? Ask the Price Pulse helper
                </button>
              </div>
              <button
                type="submit"
                disabled={Boolean(importSuccess) || errors.length > 0 || parsedCsv.errors.length > 0 || parsedCsv.products.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{importSuccess ? 'Imported successfully' : parsedCsv.products.length > 0 && parsedCsv.errors.length === 0 ? `Import ${parsedCsv.products.length} products` : 'Choose a valid CSV first'}</span>
              </button>
            </div>
          </form>
            </div>
          </details>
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

