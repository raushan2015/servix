// Author: RAUSHAN KUMAR CHAUDHARY
/** The languages of the panel, each under its own name. English is the source: every text's key is its English wording. */
export const LANGUAGES: Record<string, string> = {
  en: 'English',
  ar: 'العربية (Arabic)',
  zh: '中文 (Chinese)',
  hi: 'हिन्दी (Hindi)',
  ja: '日本語 (Japanese)',
  ko: '한국어 (Korean)',
  my: 'မြန်မာ (Myanmar)',
  ne: 'नेपाली (Nepali)',
  ru: 'Русский (Russian)',
  si: 'සිංහල (Sinhala)',
  vi: 'Tiếng Việt (Vietnamese)',
};

export const LANGUAGE_CODES = Object.keys(LANGUAGES);
export const isLanguage = (code: unknown): code is string => typeof code === 'string' && Object.hasOwn(LANGUAGES, code);

/** The browser's choice. The server reads it to render a page in that language from the first byte. */
export const LANGUAGE_COOKIE = 'lang';

/** Keeps the choice for a year and loads the panel again in it. */
export function chooseLanguage(code: string) {
  if (!isLanguage(code)) return;
  document.cookie = `${LANGUAGE_COOKIE}=${code}; Path=/; Max-Age=31536000; SameSite=Lax`;
  window.location.reload();
}

/** The language this browser shows now (the cookie), or 'en'. */
export function chosenLanguage(): string {
  if (typeof document === 'undefined') return 'en';
  const code = new RegExp(`(?:^|;\\s*)${LANGUAGE_COOKIE}=([a-z]{2})`).exec(document.cookie)?.[1];
  return isLanguage(code) ? code : 'en';
}

/** True when this browser has made a choice of its own (the sign-in page, or Profile › Preferences here). */
export const hasChosenLanguage = (): boolean => typeof document !== 'undefined' && new RegExp(`(?:^|;\\s*)${LANGUAGE_COOKIE}=`).test(document.cookie);
