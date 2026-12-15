// Author: RAUSHAN KUMAR CHAUDHARY
import * as Localization from 'expo-localization';
import { I18nManager } from 'react-native';

/** The 11 languages supported by the Servix panel. */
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

export const isLanguage = (code: unknown): code is string =>
  typeof code === 'string' && Object.prototype.hasOwnProperty.call(LANGUAGES, code);

export const isRtlLanguage = (code: string): boolean => code === 'ar';

/** Before signing in, use the phone's language if it is one of the 11, else English. */
export function deviceLanguage(): string {
  try {
    const first = Localization.getLocales?.()[0]?.languageCode?.toLowerCase();
    return isLanguage(first) ? first : 'en';
  } catch {
    return 'en';
  }
}

export function applyDirectionForLanguage(code: string): void {
  const rtl = isRtlLanguage(code);
  try {
    I18nManager.allowRTL(rtl);
    if (I18nManager.isRTL !== rtl) {
      I18nManager.forceRTL(rtl);
    }
  } catch {
    // Ignore in test environments where native I18nManager is not bridged.
  }
}
