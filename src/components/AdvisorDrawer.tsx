import React, { useEffect, useState } from 'react';
import { Bot, Send, X } from 'lucide-react';
import type { PriceRecommendation } from '../types/pricing';
import { pricePulseApi, type AssistantStatus } from '../api';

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
  'How do I upload my product CSV?',
  'My CSV import failed. What should I check?',
  'Why is GLO-109 recommended at this price?',
  'Is this using live competitor prices?',
  'What does the minimum margin rule do?',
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

type AdvisorLanguage = keyof typeof LOCALE_COPY;

const SUPPORT_COPY: Record<AdvisorLanguage, {
  import: string;
  missingColumns: string;
  duplicateSku: string;
  invalidValues: string;
  appProblem: string;
  marketData: string;
  matches: string;
  alerts: string;
  projections: string;
  sku: string;
  guardrail: (minMarginPct: number) => string;
  fallback: string;
}> = {
  English: {
    import: 'To add one product without opening a file: open Import & Rules and fill in the “Add a product here” form. Price Pulse creates a product code for you. To add many products at once, open “Have a product list already? Upload a CSV instead.” CSV imports replace the catalogue, so keep every product you want to retain in that file.',
    missingColumns: 'The CSV needs one header row with these exact columns: sku, name, cost, current_price, stock, pack_size, pack_unit. Keep the header row and make sure every product row has the same number of comma-separated values.',
    duplicateSku: 'Each product needs a unique SKU. Search the CSV for the repeated SKU, then change or remove the duplicate row. Matching ignores upper/lower case.',
    invalidValues: 'Check the row shown in the error. Cost, current_price, and pack_size must be positive numbers; stock and sales must be whole numbers zero or higher. pack_unit must be g, kg, ml, l, or pcs.',
    appProblem: 'Try refreshing the page once. If you see “API unavailable” while running locally, start the app with npm run dev. If it still fails, tell me the exact error message, which page you were on, and what you clicked. The helper cannot see your screen or send a support ticket.',
    marketData: 'This demo uses fictional competitor names and prices. It does not collect live market prices. A real source must be legally accessible and each listing should include its source and observation date.',
    matches: 'Open Unit Matches to review the 30 hand-labelled demo pairs and unit-normalized comparisons. Different pack sizes can be compared by unit price; incompatible units such as grams and millilitres should not be compared.',
    alerts: 'Open Sources & Alerts to see the demo signals. Change the percentage threshold in Import & Rules. The alerts shown here are simulated from the bundled benchmark, not live notifications.',
    projections: 'The margin impact is a simulation based on your recent sales and an estimated demand response. It is not a guaranteed result. Use What-if on a product to compare a different price before accepting a change.',
    sku: 'A SKU is your own unique code for a product, such as TEA-001. Use one different SKU per product row. You can create your own codes when filling the CSV template.',
    guardrail: (minMarginPct) => `The minimum margin rule is ${minMarginPct}%. Price Pulse calculates the floor as cost ÷ (1 − ${minMarginPct}%). Recommendations below that floor are blocked. You can change the floor in Import & Rules.`,
    fallback: 'I can help with catalogue uploads, CSV errors, price recommendations, margin rules, product matches, alerts, and market-data sources. Tell me the SKU or paste the exact error message so I can be more specific.',
  },
  'Hindi (हिन्दी)': {
    import: 'एक उत्पाद बिना फ़ाइल के जोड़ने के लिए Import & Rules खोलें और “Add a product here” फ़ॉर्म भरें। Price Pulse आपके लिए product code बना देगा। कई उत्पाद जोड़ने के लिए “Have a product list already? Upload a CSV instead” खोलें। CSV import मौजूदा सूची बदलता है, इसलिए फ़ाइल में वे सभी उत्पाद रखें जिन्हें आप रखना चाहते हैं।',
    missingColumns: 'CSV में एक header row और ये कॉलम होने चाहिए: sku, name, cost, current_price, stock, pack_size, pack_unit। हर उत्पाद वाली पंक्ति में कॉलम की संख्या समान रखें।',
    duplicateSku: 'हर उत्पाद का SKU अलग होना चाहिए। CSV में दोहराया गया SKU खोजकर उसकी पंक्ति बदलें या हटाएँ। बड़े और छोटे अक्षरों को अलग नहीं माना जाता।',
    invalidValues: 'Error में बताई गई पंक्ति जाँचें। Cost, current_price और pack_size धनात्मक संख्या हों। Stock और sales शून्य या उससे बड़ी पूर्ण संख्या हों। pack_unit में g, kg, ml, l या pcs लिखें।',
    appProblem: 'पहले पेज refresh करें। स्थानीय कंप्यूटर पर “API unavailable” दिखे तो npm run dev चलाएँ। फिर भी समस्या हो तो exact error, पेज का नाम और आपने क्या क्लिक किया—यह भेजें।',
    marketData: 'इस demo में competitor के नाम और कीमतें काल्पनिक हैं। Live market prices नहीं जुटाए जाते। असली source कानूनी रूप से उपलब्ध होना चाहिए और हर listing के साथ source और तारीख होनी चाहिए।',
    matches: '30 demo product pairs और pack-size तुलना देखने के लिए Unit Matches खोलें। अलग pack size की तुलना प्रति-unit कीमत से हो सकती है; grams और millilitres जैसे अलग units की तुलना नहीं करनी चाहिए।',
    alerts: 'Demo signals देखने के लिए Sources & Alerts खोलें। Percentage सीमा Import & Rules में बदलें। ये alerts bundled synthetic data से बने हैं, live notifications नहीं हैं।',
    projections: 'Margin impact आपके हाल के sales और अनुमानित demand response पर आधारित simulation है, guaranteed result नहीं। Price स्वीकार करने से पहले product के What-if में दूसरी कीमत जाँचें।',
    sku: 'SKU किसी product का unique code है, जैसे TEA-001। हर product row के लिए अलग SKU रखें। CSV template भरते समय अपना code बना सकते हैं।',
    guardrail: (minMarginPct) => `न्यूनतम margin नियम ${minMarginPct}% है। न्यूनतम कीमत = cost ÷ (1 − ${minMarginPct}%)। इससे कम कीमत की recommendation रोक दी जाती है। इसे Import & Rules में बदलें।`,
    fallback: 'मैं CSV upload, import errors, price recommendations, margin rules, product matching, alerts और market sources में मदद कर सकता हूँ। SKU या exact error लिखें ताकि मैं सही जवाब दे सकूँ।',
  },
  Hinglish: {
    import: 'Ek product bina file ke add karne ke liye Import & Rules kholen aur “Add a product here” form bharein. Price Pulse aapke liye product code bana dega. Bahut saare products add karne hon to “Have a product list already? Upload a CSV instead” kholen. CSV import purani list replace karta hai, isliye file mein saare products rakhein.',
    missingColumns: 'CSV mein header row aur ye columns chahiye: sku, name, cost, current_price, stock, pack_size, pack_unit. Har product row mein columns ki ginti same rakhein.',
    duplicateSku: 'Har product ka SKU unique hona chahiye. CSV mein repeated SKU dhoondhkar duplicate row badlein ya hata dein. Capital/small letters ko same maana jaata hai.',
    invalidValues: 'Error mein dikhayi row check karein. Cost, current_price, pack_size positive numbers hone chahiye; stock aur sales zero ya usse bade whole numbers. pack_unit: g, kg, ml, l ya pcs.',
    appProblem: 'Page ek baar refresh karein. Local computer par “API unavailable” aaye to npm run dev chalayein. Problem rahe to exact error, kaunsa page tha, aur aapne kya click kiya batayein.',
    marketData: 'Demo mein competitor names aur prices fictional hain; live market prices collect nahi hote. Real source legally accessible hona chahiye, aur listing ke saath source aur date honi chahiye.',
    matches: 'Unit Matches kholkar 30 demo pairs aur pack-size comparison dekhein. Alag pack sizes ko per-unit price se compare kar sakte hain; grams aur millilitres ko compare nahi karna chahiye.',
    alerts: 'Demo signals ke liye Sources & Alerts kholen. Percentage threshold Import & Rules mein badlein. Ye alerts synthetic data se hain, live notifications nahi.',
    projections: 'Margin impact recent sales aur estimated demand response par based simulation hai, guarantee nahi. Price accept karne se pehle product ke What-if mein alternate price check karein.',
    sku: 'SKU product ka unique code hota hai, jaise TEA-001. Har product row ka alag SKU rakhein; template bharte waqt apna code bana sakte hain.',
    guardrail: (minMarginPct) => `Minimum margin rule ${minMarginPct}% hai. Floor price = cost ÷ (1 − ${minMarginPct}%). Isse neeche recommendation block hoti hai. Import & Rules mein isse badlein.`,
    fallback: 'Main CSV upload, import errors, price recommendation, margin rules, product matches, alerts, aur market source par help kar sakta hoon. SKU ya exact error bhejein.',
  },
  'Tamil (தமிழ்)': {
    import: 'கோப்பு இல்லாமல் ஒரு பொருளைச் சேர்க்க Import & Rules திறந்து “Add a product here” படிவத்தை நிரப்பவும். Price Pulse product code உருவாக்கும். பல பொருட்களைச் சேர்க்க “Have a product list already? Upload a CSV instead” திறக்கவும். CSV இறக்குமதி தற்போதைய பட்டியலை மாற்றும்; வைத்திருக்க வேண்டிய எல்லா பொருட்களையும் கோப்பில் சேர்க்கவும்.',
    missingColumns: 'CSV-யில் header row மற்றும் sku, name, cost, current_price, stock, pack_size, pack_unit பத்திகள் இருக்க வேண்டும். ஒவ்வொரு பொருள் வரியிலும் ஒரே எண்ணிக்கையிலான பத்திகள் இருக்கட்டும்.',
    duplicateSku: 'ஒவ்வொரு பொருளுக்கும் தனித்த SKU தேவை. மீண்டும் வரும் SKU-ஐ கண்டுபிடித்து அந்த வரியை மாற்றவும் அல்லது நீக்கவும்.',
    invalidValues: 'பிழை காட்டும் வரியைச் சரிபார்க்கவும். Cost, current_price, pack_size நேர்மறை எண்கள்; stock மற்றும் sales முழு எண்கள். pack_unit: g, kg, ml, l அல்லது pcs.',
    appProblem: 'பக்கத்தை refresh செய்யவும். உள்ளூரில் “API unavailable” வந்தால் npm run dev இயக்கவும். தொடர்ந்தால் பிழைச் செய்தி, பக்கத்தின் பெயர், செய்த செயலை அனுப்பவும்.',
    marketData: 'இந்த demo-வில் போட்டியாளர் பெயரும் விலையும் கற்பனையானவை; நேரடி சந்தை விலை சேகரிப்பு இல்லை. உண்மையான தரவுக்கு சட்டப்படி அணுகக்கூடிய மூலமும் தேதியும் தேவை.',
    matches: '30 demo பொருள் இணைகளையும் pack அளவு ஒப்பீட்டையும் பார்க்க Unit Matches திறக்கவும். வேறு அளவுகளை unit விலையால் ஒப்பிடலாம்; grams மற்றும் millilitres ஒப்பிடக் கூடாது.',
    alerts: 'Demo signals பார்க்க Sources & Alerts திறக்கவும். Percentage வரம்பை Import & Rules-ல் மாற்றவும். இவை synthetic data; நேரடி notifications அல்ல.',
    projections: 'Margin impact என்பது விற்பனை வரலாறு மற்றும் கணிக்கப்பட்ட demand அடிப்படையிலான simulation; உறுதியான முடிவு அல்ல. விலையை ஏற்குமுன் What-if-ல் மாற்று விலையைப் பாருங்கள்.',
    sku: 'SKU என்பது ஒரு பொருளுக்கான தனிப்பட்ட code, உதாரணம் TEA-001. ஒவ்வொரு product row-க்கும் வேறு SKU கொடுக்கவும்.',
    guardrail: (minMarginPct) => `குறைந்தபட்ச margin விதி ${minMarginPct}%. Floor price = cost ÷ (1 − ${minMarginPct}%). இதற்கு கீழான பரிந்துரைகள் தடுக்கப்படும். Import & Rules-ல் மாற்றவும்.`,
    fallback: 'CSV upload, import பிழைகள், விலை பரிந்துரை, margin விதிகள், product match, alerts பற்றி உதவ முடியும். SKU அல்லது சரியான பிழைச் செய்தியை எழுதவும்.',
  },
  'Marathi (मराठी)': {
    import: 'फाइल न उघडता एक उत्पादन जोडण्यासाठी Import & Rules उघडा आणि “Add a product here” फॉर्म भरा. Price Pulse तुमच्यासाठी product code तयार करेल. अनेक उत्पादने जोडण्यासाठी “Have a product list already? Upload a CSV instead” उघडा. CSV आयात केल्यावर सध्याची यादी बदलते; ठेवायची सर्व उत्पादने फाइलमध्ये ठेवा.',
    missingColumns: 'CSV मध्ये header row आणि sku, name, cost, current_price, stock, pack_size, pack_unit हे कॉलम आवश्यक आहेत. प्रत्येक उत्पादनाच्या ओळीत कॉलमची संख्या समान ठेवा.',
    duplicateSku: 'प्रत्येक उत्पादनाचा SKU वेगळा हवा. CSV मधील पुन्हा आलेला SKU शोधून ती ओळ बदला किंवा काढा.',
    invalidValues: 'Error मध्ये दाखवलेली ओळ तपासा. Cost, current_price, pack_size धनात्मक संख्या असाव्यात; stock आणि sales पूर्ण संख्या असाव्यात. pack_unit: g, kg, ml, l किंवा pcs.',
    appProblem: 'पेज refresh करा. स्थानिक संगणकावर “API unavailable” आल्यास npm run dev चालवा. तरीही समस्या असल्यास अचूक error, पेजचे नाव आणि तुम्ही काय क्लिक केले ते सांगा.',
    marketData: 'या demo मधील स्पर्धकांची नावे व किमती काल्पनिक आहेत; live market prices गोळा होत नाहीत. खऱ्या डेटासाठी कायदेशीर source आणि तारीख आवश्यक आहे.',
    matches: '30 demo product pairs आणि pack-size तुलना पाहण्यासाठी Unit Matches उघडा. वेगवेगळ्या pack sizes ची प्रति-unit किंमतीने तुलना होऊ शकते; grams आणि millilitres ची तुलना करू नये.',
    alerts: 'Demo signals पाहण्यासाठी Sources & Alerts उघडा. Percentage threshold Import & Rules मध्ये बदला. हे alerts synthetic data मधून आहेत, live notifications नाहीत.',
    projections: 'Margin impact हा अलीकडील sales आणि अंदाजित demand response वर आधारित simulation आहे; हमीचा परिणाम नाही. किंमत स्वीकारण्याआधी What-if तपासा.',
    sku: 'SKU म्हणजे उत्पादनाचा वेगळा code, उदा. TEA-001. प्रत्येक product row साठी वेगळा SKU ठेवा.',
    guardrail: (minMarginPct) => `किमान margin नियम ${minMarginPct}% आहे. Floor price = cost ÷ (1 − ${minMarginPct}%). याखालील सूचना रोखल्या जातात. Import & Rules मध्ये बदला.`,
    fallback: 'CSV upload, import errors, price recommendations, margin rules, product matches आणि alerts याबद्दल मदत करू शकतो. SKU किंवा अचूक error लिहा.',
  },
};

function createLocalAnswer(
  question: string,
  language: AdvisorLanguage,
  businessName: string,
  minMarginPct: number,
  recommendations: PriceRecommendation[]
): string {
  const copy = LOCALE_COPY[language];
  const support = SUPPORT_COPY[language];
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

  const asksCsv = /csv|import|upload|excel|spreadsheet|catalog|catalogue|data file|add (a )?(product|price)|new product|current_price|फ़ाइल|कैटलॉग|आयात|பதிவேற்ற|பட்டியல்|अपलोड|कॅटलॉग/.test(normalizedQuestion);
  const asksForErrorHelp = /error|failed|fail|issue|problem|bug|not working|cannot|can't|doesn't work|invalid|missing|त्रुटि|समस्या|பிழை|அडचण|चूक/.test(normalizedQuestion);
  const asksForColumns = /column|header|required|missing|कॉलम|पत्तி|कॉलम|शीर्षक/.test(normalizedQuestion);
  const asksForDuplicate = /duplicate|repeated|same sku|दोहर|duplicate sku|மீண்டும்|पुन्हा/.test(normalizedQuestion);
  const asksForInvalidValues = /invalid|positive|number|pack_unit|pack size|stock|cost|price.*csv|csv.*price|कीमत|कीमत.*फ़ाइल/.test(normalizedQuestion);
  const asksForMarket = /competitor|competitor price|market data|live price|source|scrap|डेटा|प्रतिस्पर्धी|சந்தை|स्पर्धक/.test(normalizedQuestion);
  const asksForGuardrail = /guardrail|minimum margin|margin floor|floor price|cost plus|न्यूनतम मार्जिन|margin नियम|விளிம்பு|margin नियम/.test(normalizedQuestion);
  const asksForMatches = /match|matching|matched|unit price|pack size|product match|match accuracy|मिलान|unit matches|பொருத்த|जुळणी/.test(normalizedQuestion);
  const asksForAlerts = /alert|notification|stockout|price change|threshold|अलर्ट|सूचना|எச்சரிக்கை|सूचना/.test(normalizedQuestion);
  const asksForProjection = /projection|simulat|what.if|expected|forecast|estimate|impact|अंदाज़|अनुमान|கணிப்பு|अंदाज/.test(normalizedQuestion);
  const asksForSku = /what is sku|what's sku|sku meaning|sku क्या|sku म्हणजे|sku என்றால்/.test(normalizedQuestion);
  const asksForAppGuide = /how do i|how to|where|help|what can|use the app|guide|कहाँ|कैसे|எப்படி|कसे/.test(normalizedQuestion);

  if (asksCsv) {
    if (asksForDuplicate) return support.duplicateSku;
    if (asksForErrorHelp && asksForColumns) return support.missingColumns;
    if (asksForErrorHelp && asksForInvalidValues) return support.invalidValues;
    if (asksForErrorHelp) return `${support.missingColumns}\n\n${support.duplicateSku}\n\n${support.invalidValues}`;
    return support.import;
  }
  if (asksForMarket) return support.marketData;
  if (asksForGuardrail) return support.guardrail(minMarginPct);
  if (asksForMatches) return support.matches;
  if (asksForAlerts) return support.alerts;
  if (asksForProjection) return support.projections;
  if (asksForSku) return support.sku;
  if (asksForErrorHelp) return support.appProblem;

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
  const asksPricing = /price|pricing|recommend|sell|product|sku|margin|profit|market|overpriced|underpriced|कीमत|मूल्य|मुनाफा|நிலை|விலை|किंमत|नफा/.test(normalizedQuestion);
  if (!selected && !asksPricing && !asksForAppGuide) return support.fallback;
  if (!selected && asksForAppGuide) return `${support.import}\n\n${support.marketData}`;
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
    const guardrailConstrainsPrice = rec.guardrailFloorPrice > rec.position.medianMarketPrice
      && rec.recommendedPrice <= rec.guardrailFloorPrice + 0.01;
    const rationale = selected === rec && language === 'English'
      ? rec.guardrailApplied || guardrailConstrainsPrice
        ? `\nYour ${rec.minMarginPct}% margin guardrail sets the lowest allowed price at ₹${formatPrice(rec.guardrailFloorPrice)}, above the market median of ₹${formatPrice(rec.position.medianMarketPrice)}. A lower market-matching price would break your guardrail. Consider reducing cost or changing the guardrail only if you choose to accept a lower margin.`
        : `\n${rec.reasonSummary} ${rec.positioningAdvice}`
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
  const [conversationId] = useState(() => crypto.randomUUID());
  const [language, setLanguage] = useState('English');
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [assistantStatus, setAssistantStatus] = useState<AssistantStatus | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [requestError, setRequestError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let isCurrent = true;
    pricePulseApi.getAssistantStatus()
      .then((status) => { if (isCurrent) setAssistantStatus(status); })
      .catch(() => {
        if (isCurrent) setAssistantStatus({ provider: 'Gemini', available: false, model: 'gemini-3.8-flash' });
      });
    return () => { isCurrent = false; };
  }, [isOpen]);

  if (!isOpen) return null;

  const askQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;
    const selectedLanguage = language in LOCALE_COPY
      ? language as AdvisorLanguage
      : 'English';
    setTurns((prev) => [
      ...prev,
      { role: 'user', text: trimmed },
    ]);
    setQuestion('');
    setIsSending(true);
    setRequestError('');

    const context = {
      businessName,
      minimumMarginPercent: minMarginPct,
      appGuidance: {
        import: 'Import & Rules lets the owner add a product directly with a simple form; Price Pulse generates its code. The optional CSV import is for many products and replaces the current product list.',
        requiredCsvColumns: ['sku', 'name', 'cost', 'current_price', 'stock', 'pack_size', 'pack_unit'],
        optionalCsvColumns: ['sales_m1', 'sales_m2', 'sales_m3', 'category', 'is_premium'],
        liveMarketPrices: false,
        marketDataNotice: 'Demo competitor names, prices, stock and observation dates are synthetic.',
        recommendationNotice: 'Projected sales and margin effects are estimates, not guaranteed outcomes.',
        pricingTermDefinitions: {
          grossMargin: '(selling price - cost) / selling price',
          minimumAllowedPrice: 'cost / (1 - minimum margin percent)',
          salesOrder: 'monthlySales is oldest month to most recent month',
        },
      },
      products: recommendations.map((rec) => ({
        sku: rec.sku,
        name: rec.product.name,
        category: rec.product.category,
        brand: rec.product.brand,
        cost: rec.product.cost,
        currentPrice: rec.product.currentPrice,
        stock: rec.product.stock,
        packSize: rec.product.packSize,
        packUnit: rec.product.packUnit,
        monthlySales: rec.product.monthlySales,
        decisionStatus: rec.status,
        decidedAt: rec.decidedAt,
        position: rec.position.positionLabel,
        marketMedian: rec.position.medianMarketPrice,
        recommendedPrice: rec.recommendedPrice,
        minimumPriceFloor: rec.guardrailFloorPrice,
        currentMarginPercent: rec.currentMarginPct,
        recommendedMarginPercent: rec.recommendedMarginPct,
        projectedMonthlyMarginChange: rec.expectedMonthlyMarginDelta,
        projectedMonthlyRevenueChange: rec.expectedMonthlyRevenueDelta,
        expectedMonthlyUnitsCurrent: rec.expectedMonthlyUnitsCurrent,
        expectedMonthlyUnitsRecommended: rec.expectedMonthlyUnitsRecommended,
        estimatedElasticity: rec.estimatedElasticity,
        reasoning: rec.reasonSummary,
        positioningAdvice: rec.positioningAdvice,
        marketMatches: rec.matches.map((match) => ({
          competitor: match.listing.competitorName,
          title: match.listing.title,
          price: match.listing.price,
          packSize: match.listing.packSize,
          packUnit: match.listing.packUnit,
          unitPrice: match.competitorUnitPrice,
          equivalentPackPrice: match.equivalentPackPrice,
          source: match.listing.sourceName,
          sourceType: match.listing.sourceType,
          observedOn: match.listing.fetchedAt,
          inStock: match.listing.inStock,
          isStale: match.isStale,
        })),
      })),
    };

    try {
      let status = assistantStatus;
      if (!status) {
        status = await pricePulseApi.getAssistantStatus();
        setAssistantStatus(status);
      }
      let answer: string;
      if (status.available) {
        const response = await pricePulseApi.askAssistant({
          conversationId,
          question: trimmed,
          responseLanguage: selectedLanguage,
          context,
        });
        answer = response.answer;
      } else {
        answer = `${createLocalAnswer(trimmed, selectedLanguage, businessName, minMarginPct, recommendations)}\n\nGemini AI is not connected yet. For this computer, add your key to the local .env file and restart Price Pulse. The built-in guide can still help with common app questions.`;
      }
      setTurns((prev) => [...prev, { role: 'advisor', text: answer }]);
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : 'The AI assistant could not answer. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Price Pulse AI Assistant"
      className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end"
    >
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center text-teal-800">
              <Bot className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-display font-semibold text-slate-900">
                Price Pulse AI Assistant
              </h2>
              <p className="text-xs text-slate-500">
                Ask in your own words about anything
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help agent"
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
                Ask a question naturally about {businessName}, products, pricing, CSV imports, an error, or another topic. When Gemini is connected, it can use your catalogue and the {minMarginPct}% margin floor for answers.
              </p>
              <div className={`p-3 border rounded-lg text-[11px] leading-relaxed ${assistantStatus?.available ? 'bg-teal-50 border-teal-100 text-teal-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                {assistantStatus?.available
                  ? `Gemini AI connected (${assistantStatus.model}). It reads your current store data and recent chat turns when answering; it is grounded for this business, not fine-tuned on it. Your question, recent chat turns, and relevant store data go to Google. Gemini uses store:false. Price Pulse keeps recent turns in server memory for up to 30 minutes so follow-up questions make sense; chats are not written to the database.`
                  : assistantStatus
                    ? 'Gemini AI is not configured. For this computer, put your key in the local .env file and restart Price Pulse. For a hosted app, add GEMINI_API_KEY to the server environment. The built-in guide still answers common app questions. Demo competitor prices are synthetic.'
                    : 'Checking Gemini connection…'}
              </div>
              <div className="space-y-2">
                <div className="text-[11px] font-medium text-slate-500">
                  Try one of these
                </div>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => askQuestion(q)}
                    disabled={isSending}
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

          {isSending && (
            <div role="status" className="p-3.5 rounded-xl text-xs leading-relaxed bg-slate-50 border border-slate-200 text-slate-500 mr-4">
              Gemini is thinking…
            </div>
          )}
          {requestError && (
            <div role="alert" className="p-3 rounded-lg text-xs leading-relaxed bg-red-50 border border-red-200 text-red-800">
              {requestError}
            </div>
          )}

        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            askQuestion(question);
          }}
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
        >
          <label htmlFor="advisor-input" className="sr-only">
            Ask the Price Pulse AI assistant
          </label>
          <input
            id="advisor-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask anything about your business or app…"
            className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <button
            type="submit"
            disabled={!question.trim() || isSending}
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

