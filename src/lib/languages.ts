/**
 * Languages captions can be translated into.
 * `code` is the BCP 47 tag browsers use (Chrome's built-in Translator API); `nllb` is the
 * FLORES-200 code of Meta's NLLB-200 model, which covers every language here (codes checked
 * against the model's tokenizer).
 */
export type Language = { code: string; name: string; nllb: string; rtl?: true };

export const LANGUAGES: Language[] = [
  { code: 'am', name: 'Amharic', nllb: 'amh_Ethi' },
  { code: 'ar', name: 'Arabic', nllb: 'arb_Arab', rtl: true },
  { code: 'az', name: 'Azerbaijani', nllb: 'azj_Latn' },
  { code: 'bn', name: 'Bengali', nllb: 'ben_Beng' },
  { code: 'bg', name: 'Bulgarian', nllb: 'bul_Cyrl' },
  { code: 'my', name: 'Burmese', nllb: 'mya_Mymr' },
  { code: 'zh', name: 'Chinese (Simplified)', nllb: 'zho_Hans' },
  { code: 'zh-Hant', name: 'Chinese (Traditional)', nllb: 'zho_Hant' },
  { code: 'hr', name: 'Croatian', nllb: 'hrv_Latn' },
  { code: 'cs', name: 'Czech', nllb: 'ces_Latn' },
  { code: 'da', name: 'Danish', nllb: 'dan_Latn' },
  { code: 'prs', name: 'Dari', nllb: 'prs_Arab', rtl: true },
  { code: 'nl', name: 'Dutch', nllb: 'nld_Latn' },
  { code: 'en', name: 'English', nllb: 'eng_Latn' },
  { code: 'fil', name: 'Filipino (Tagalog)', nllb: 'tgl_Latn' },
  { code: 'fi', name: 'Finnish', nllb: 'fin_Latn' },
  { code: 'fr', name: 'French', nllb: 'fra_Latn' },
  { code: 'de', name: 'German', nllb: 'deu_Latn' },
  { code: 'el', name: 'Greek', nllb: 'ell_Grek' },
  { code: 'gu', name: 'Gujarati', nllb: 'guj_Gujr' },
  { code: 'ha', name: 'Hausa', nllb: 'hau_Latn' },
  { code: 'he', name: 'Hebrew', nllb: 'heb_Hebr', rtl: true },
  { code: 'hi', name: 'Hindi', nllb: 'hin_Deva' },
  { code: 'hu', name: 'Hungarian', nllb: 'hun_Latn' },
  { code: 'id', name: 'Indonesian', nllb: 'ind_Latn' },
  { code: 'it', name: 'Italian', nllb: 'ita_Latn' },
  { code: 'ja', name: 'Japanese', nllb: 'jpn_Jpan' },
  { code: 'kk', name: 'Kazakh', nllb: 'kaz_Cyrl' },
  { code: 'km', name: 'Khmer', nllb: 'khm_Khmr' },
  { code: 'ko', name: 'Korean', nllb: 'kor_Hang' },
  { code: 'kmr', name: 'Kurdish (Kurmanji)', nllb: 'kmr_Latn' },
  { code: 'ckb', name: 'Kurdish (Sorani)', nllb: 'ckb_Arab', rtl: true },
  { code: 'ms', name: 'Malay', nllb: 'zsm_Latn' },
  { code: 'mr', name: 'Marathi', nllb: 'mar_Deva' },
  { code: 'ne', name: 'Nepali', nllb: 'npi_Deva' },
  { code: 'no', name: 'Norwegian', nllb: 'nob_Latn' },
  { code: 'ps', name: 'Pashto', nllb: 'pbt_Arab', rtl: true },
  { code: 'fa', name: 'Persian (Farsi)', nllb: 'pes_Arab', rtl: true },
  { code: 'pl', name: 'Polish', nllb: 'pol_Latn' },
  { code: 'pt', name: 'Portuguese', nllb: 'por_Latn' },
  { code: 'pa', name: 'Punjabi', nllb: 'pan_Guru' },
  { code: 'ro', name: 'Romanian', nllb: 'ron_Latn' },
  { code: 'ru', name: 'Russian', nllb: 'rus_Cyrl' },
  { code: 'sr', name: 'Serbian', nllb: 'srp_Cyrl' },
  { code: 'si', name: 'Sinhala', nllb: 'sin_Sinh' },
  { code: 'so', name: 'Somali', nllb: 'som_Latn' },
  { code: 'es', name: 'Spanish', nllb: 'spa_Latn' },
  { code: 'sw', name: 'Swahili', nllb: 'swh_Latn' },
  { code: 'sv', name: 'Swedish', nllb: 'swe_Latn' },
  { code: 'tg', name: 'Tajik', nllb: 'tgk_Cyrl' },
  { code: 'ta', name: 'Tamil', nllb: 'tam_Taml' },
  { code: 'te', name: 'Telugu', nllb: 'tel_Telu' },
  { code: 'th', name: 'Thai', nllb: 'tha_Thai' },
  { code: 'tr', name: 'Turkish', nllb: 'tur_Latn' },
  { code: 'uk', name: 'Ukrainian', nllb: 'ukr_Cyrl' },
  { code: 'ur', name: 'Urdu', nllb: 'urd_Arab', rtl: true },
  { code: 'uz', name: 'Uzbek', nllb: 'uzn_Latn' },
  { code: 'vi', name: 'Vietnamese', nllb: 'vie_Latn' },
  { code: 'yo', name: 'Yoruba', nllb: 'yor_Latn' },
];

export const languageByCode = (code: string): Language | undefined => LANGUAGES.find((l) => l.code === code);

const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0;

// A few of the most frequent words per language: enough to tell Latin-script languages apart.
const COMMON: Record<string, string> = {
  en: 'the and is you that it to of in this what we are was have for not with',
  es: 'el la los las que y es en un una por con para no lo pero muy como',
  fr: 'le la les et est des une je vous pas que qui dans pour ce il elle',
  de: 'der die das und ist nicht ich du ein eine zu mit auf den sie es',
  pt: 'o os que e é não um uma para com você do da em mas muito',
  it: 'il di che è non un una per sono con ma gli questo anche molto',
  nl: 'de het een en is van ik je niet dat op te zijn wat er',
  tr: 'bir ve bu da için ne çok ben sen var değil gibi ama daha',
  id: 'yang dan di ini itu dengan untuk tidak saya kamu ada akan',
  pl: 'nie to się na że jest do co jak ale tak już',
  sv: 'och att det är som på en jag inte med för har',
  ro: 'și în nu este că pe cu o un ce mai care',
  fil: 'ang ng sa mga na ay ako ko hindi siya',
  sw: 'na ya wa kwa ni za katika hii hiyo kuwa',
  vi: 'là và của có không tôi một những được này',
};
const COMMON_SETS = Object.fromEntries(Object.entries(COMMON).map(([k, v]) => [k, new Set(v.split(' '))]));

/**
 * Best guess at the language a transcript is in, from its script and most common words.
 * Used to preselect "From" when translating; the user can always correct it.
 */
export function guessLanguage(text: string): string {
  const t = text.normalize('NFC');
  const scripts: [string, number][] = [
    ['arabic', count(t, /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g)],
    ['hebrew', count(t, /[\u0590-\u05FF]/g)],
    ['cyrillic', count(t, /[\u0400-\u04FF]/g)],
    ['devanagari', count(t, /[\u0900-\u097F]/g)],
    ['bengali', count(t, /[\u0980-\u09FF]/g)],
    ['gurmukhi', count(t, /[\u0A00-\u0A7F]/g)],
    ['gujarati', count(t, /[\u0A80-\u0AFF]/g)],
    ['tamil', count(t, /[\u0B80-\u0BFF]/g)],
    ['telugu', count(t, /[\u0C00-\u0C7F]/g)],
    ['sinhala', count(t, /[\u0D80-\u0DFF]/g)],
    ['thai', count(t, /[\u0E00-\u0E7F]/g)],
    ['myanmar', count(t, /[\u1000-\u109F]/g)],
    ['khmer', count(t, /[\u1780-\u17FF]/g)],
    ['ethiopic', count(t, /[\u1200-\u137F]/g)],
    ['greek', count(t, /[\u0370-\u03FF]/g)],
    ['hangul', count(t, /[\uAC00-\uD7AF\u1100-\u11FF]/g)],
    ['kana', count(t, /[\u3040-\u30FF]/g)],
    ['han', count(t, /[\u4E00-\u9FFF]/g)],
    ['latin', count(t, /[A-Za-z\u00C0-\u024F]/g)],
  ];
  const [script, n] = scripts.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (!n) return 'en';

  switch (script) {
    case 'arabic':
      if (count(t, /[ټډړږښګڼېۍ]/g) >= 2) return 'ps';
      if (count(t, /[ٹڈڑںےۓ]/g) >= 2) return 'ur';
      if (count(t, /[ڕڵۆێ]/g) >= 2) return 'ckb';
      // Persian letters and its own yeh/kaf, against Arabic-only letters.
      return count(t, /[پچژگیک]/g) > count(t, /[ةيكىؤ]/g) ? 'fa' : 'ar';
    case 'hebrew':
      return 'he';
    case 'cyrillic':
      if (count(t, /[іїєґ]/gi) >= 2) return 'uk';
      if (count(t, /[әғқңөұүһ]/gi) >= 2) return 'kk';
      if (count(t, /[ӣӯҳҷ]/gi) >= 2) return 'tg';
      if (count(t, /[ђјљњћџ]/gi) >= 2) return 'sr';
      if (count(t, /ъ/gi) >= 3 && !/[ыэ]/i.test(t)) return 'bg';
      return 'ru';
    case 'devanagari':
      if (count(t, /आहे|आणि|च्या/g) >= 2) return 'mr';
      if (count(t, /\sछ[।\s]|हुन्छ|गर्न/g) >= 2) return 'ne';
      return 'hi';
    case 'bengali':
      return 'bn';
    case 'gurmukhi':
      return 'pa';
    case 'gujarati':
      return 'gu';
    case 'tamil':
      return 'ta';
    case 'telugu':
      return 'te';
    case 'sinhala':
      return 'si';
    case 'thai':
      return 'th';
    case 'myanmar':
      return 'my';
    case 'khmer':
      return 'km';
    case 'ethiopic':
      return 'am';
    case 'greek':
      return 'el';
    case 'hangul':
      return 'ko';
    case 'kana':
      return 'ja';
    case 'han':
      return 'zh';
  }

  // Latin script: Vietnamese has its own tone marks; otherwise vote with common words.
  if (count(t, /[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹđ]/gi) >= 3) return 'vi';
  const words = t.toLowerCase().match(/[\p{L}']+/gu) ?? [];
  let best = 'en';
  let bestScore = 0;
  for (const [lang, set] of Object.entries(COMMON_SETS)) {
    let score = 0;
    for (const w of words) if (set.has(w)) score++;
    if (score > bestScore) {
      best = lang;
      bestScore = score;
    }
  }
  return best;
}
