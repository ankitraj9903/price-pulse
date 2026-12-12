import React, { useState } from 'react';
import { Send, X } from 'lucide-react';
import type { PriceRecommendation } from '../types/pricing';

interface AdvisorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  businessName: string;
  minMarginPct: number;
  recommendations: PriceRecommendation[];
}

interface ChatTurn {
  role: 'user' | 'advisor';
  text: string;
}

const LANGUAGES = [
  'English',
  'Hindi (हिन्दी)',
  'Hinglish',
  'Tamil (தமிழ்)',
  'Marathi (मराठी)',
];

const QUICK_PROMPTS = [
  'Which 3 products need my attention first on Monday?',
  'Why should I not cut prices on Darjeeling tea?',
  'मुझे सबसे ज़्यादा मुनाफा कहाँ बढ़ सकता है? (Hindi)',
];

const LOCALE_COPY = {
  'English': {
    heading: (name: string) => `Pricing priorities for ${name}:`,
    positions: ['above market', 'below market', 'premium niche', 'near the market'],
    impact: 'simulated monthly gross-margin change',
    market: 'market median',
    unavailable: 'no available market price',
    floor: 'minimum-price floor',
    caveat: 'Demand and margin impact are projections. The demo market data is synthetic.',
  },
  'Hindi (हिन्दी)': {
    heading: (name: string) => `${name} के लिए मूल्य सुझाव:`,
    positions: ['बाज़ार से महँगा', 'बाज़ार से सस्ता', 'प्रीमियम उत्पाद', 'बाज़ार के करीब'],
    impact: 'मासिक सकल मार्जिन का अनुमानित बदलाव',
    market: 'बाज़ार का मध्य मूल्य',
    unavailable: 'उपलब्ध बाज़ार मूल्य नहीं',
    floor: 'न्यूनतम कीमत सीमा',
    caveat: 'माँग और मार्जिन के आँकड़े अनुमान हैं। डेमो का बाज़ार डेटा काल्पनिक है।',
  },
  'Hinglish': {
    heading: (name: string) => `${name} ke liye pricing priorities:`,
    positions: ['market se mehenga', 'market se sasta', 'premium product', 'market ke paas'],
    impact: 'simulated monthly gross-margin change',
    market: 'market median',
    unavailable: 'available market price nahi hai',
    floor: 'minimum-price floor',
    caveat: 'Demand aur margin impact projections hain. Demo market data synthetic hai.',
  },
  'Tamil (தமிழ்)': {
    heading: (name: string) => `${name} விலை பரிந்துரைகள்:`,
    positions: ['சந்தையை விட அதிகம்', 'சந்தையை விட குறைவு', 'பிரீமியம் தயாரிப்பு', 'சந்தைக்கு அருகில்'],
    impact: 'மாதாந்திர மொத்த லாப மாற்றம் (கணிப்பு)',
    market: 'சந்தை நடு விலை',
    unavailable: 'கிடைக்கும் சந்தை விலை இல்லை',
    floor: 'குறைந்தபட்ச விலை வரம்பு',
    caveat: 'விற்பனை மற்றும் லாப மாற்றங்கள் கணிப்புகள். டெமோ சந்தைத் தரவு கற்பனையானது.',
  },
  'Marathi (मराठी)': {
    heading: (name: string) => `${name} साठी किंमत सूचना:`,
    positions: ['बाजारापेक्षा महाग', 'बाजारापेक्षा स्वस्त', 'प्रीमियम उत्पादन', 'बाजाराच्या जवळ'],
    impact: 'मासिक एकूण नफ्यातील अंदाजित बदल',
    market: 'बाजारातील मध्यम किंमत',
    unavailable: 'उपलब्ध बाजारभाव नाही',
    floor: 'किमान किंमत मर्यादा',
    caveat: 'विक्री व नफ्यातील बदल हे अंदाज आहेत. डेमोमधील बाजार डेटा काल्पनिक आहे.',
  },
} as const;

function createLocalAnswer(
  question: string,
  language: keyof typeof LOCALE_COPY,
  businessName: string,
  recommendations: PriceRecommendation[]
): string {
  const copy = LOCALE_COPY[language];
  const normalizedQuestion = question.toLowerCase();
  const exactSku = recommendations.find((rec) => normalizedQuestion.includes(rec.sku.toLowerCase()));
  const namedProduct = recommendations
    .map((rec) => ({
      rec,
      score: rec.product.name
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 4 && normalizedQuestion.includes(token)).length,
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)[0]?.rec;

  const asksProfit = /profit|margin|gain|मुनाफा|नफा|லாபம்/.test(normalizedQuestion);
  const asksForSeveral = /\b(3|three|top|all|products|skus)\b/.test(normalizedQuestion);
  const priorityPool = recommendations.some((rec) => rec.status === 'pending')
    ? recommendations.filter((rec) => rec.status === 'pending')
    : recommendations;
  const ranked = [...priorityPool].sort((a, b) =>
    asksProfit
      ? b.expectedMonthlyMarginDelta - a.expectedMonthlyMarginDelta
      : Math.abs(b.expectedMonthlyMarginDelta) - Math.abs(a.expectedMonthlyMarginDelta)
  );
  const selected = exactSku ?? namedProduct;
  const targets = selected ? [selected] : ranked.slice(0, asksForSeveral ? 3 : 1);
  const statusIndex = (rec: PriceRecommendation) => {
    switch (rec.position.positionLabel) {
      case 'Overpriced': return 0;
      case 'Underpriced': return 1;
      case 'Premium Niche': return 2;
      default: return 3;
    }
  };
  const formatPrice = (value: number) => Math.round(value).toLocaleString('en-IN');
  const lines = targets.map((rec, index) => {
    const market = rec.matches.some((match) => match.listing.inStock)
      ? `${copy.market}: ₹${formatPrice(rec.position.medianMarketPrice)}`
      : copy.unavailable;
    const delta = rec.expectedMonthlyMarginDelta;
    const rationale = selected === rec && language === 'English'
      ? `\n${rec.reasonSummary} ${rec.positioningAdvice}`
      : '';
    return `${index + 1}. ${rec.product.name} (${rec.sku}): ${copy.positions[statusIndex(rec)]}. ₹${formatPrice(rec.product.currentPrice)} → ₹${formatPrice(rec.recommendedPrice)}; ${market}; ${copy.impact}: ${delta >= 0 ? '+' : '−'}₹${formatPrice(Math.abs(delta))}. ${copy.floor}: ₹${formatPrice(rec.guardrailFloorPrice)} (${rec.minMarginPct}%).${rationale}`;
  });

  return [copy.heading(businessName), ...lines, copy.caveat].join('\n\n');
}

export const AdvisorDrawer: React.FC<AdvisorDrawerProps> = ({
  isOpen,
  onClose,
  businessName,
  minMarginPct,
  recommendations,
}) => {
  const [language, setLanguage] = useState('English');
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);

  if (!isOpen) return null;

  const askQuestion = (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;
    const selectedLanguage = language in LOCALE_COPY
      ? language as keyof typeof LOCALE_COPY
      : 'English';
    const answer = createLocalAnswer(trimmed, selectedLanguage, businessName, recommendations);
    setTurns((prev) => [
      ...prev,
      { role: 'user', text: trimmed },
      { role: 'advisor', text: answer },
    ]);
    setQuestion('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Plain-Language Pricing Advisor"
      className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end"
    >
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-900">
              Pricing Advisor
            </h2>
            <p className="text-xs text-slate-500">
              Offline guidance grounded in your catalogue
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pricing advisor"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <label
            htmlFor="advisor-lang"
            className="text-xs font-medium text-slate-700"
          >
            Response Language
          </label>
          <select
            id="advisor-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {turns.length === 0 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Ask about any SKU in {businessName}. Advice is grounded in your costs, {minMarginPct}% minimum margin guardrail, and matched market prices.
              </p>
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-slate-500">
                  Suggested questions
                </div>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => askQuestion(q)}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {turns.map((turn, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-xl text-xs leading-relaxed whitespace-pre-wrap ${
                turn.role === 'user'
                  ? 'bg-slate-900 text-white ml-8'
                  : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4'
              }`}
            >
              {turn.text}
            </div>
          ))}

        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(question);
          }}
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <label htmlFor="advisor-input" className="sr-only">
            Ask a pricing question
          </label>
          <input
            id="advisor-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask e.g. Should I discount Ashwagandha?"
            className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <button
            type="submit"
            disabled={!question.trim()}
            aria-label="Send question"
            className="p-2 text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 rounded-lg transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

