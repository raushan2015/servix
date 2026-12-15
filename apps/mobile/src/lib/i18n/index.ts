// Author: RAUSHAN KUMAR CHAUDHARY
import { LanguageContext, LanguageProvider, active, setActiveLanguage, useLanguage } from './context';

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

/**
 * Translate an English text using the active dictionary, with `{name}` interpolation.
 * Works both inside and outside React components.
 */
export function t(key: string, values?: Record<string, string | number | null | undefined>): string {
  const text = typeof key === 'string' ? key : String(key ?? '');
  const trimmed = text.trim();
  const found = active.dictionary?.[trimmed];
  const said = found ? text.replace(trimmed, () => found) : text;
  return values
    ? said.replace(PLACEHOLDER, (whole, name: string) => (name in values ? String(values[name] ?? '') : whole))
    : said;
}

/** Marks a text for lang-sync where it is defined outside a component; display it with t(x). */
export const tk = (text: string): string => text;

export {
  LANGUAGES,
  LANGUAGE_CODES,
  isLanguage,
  isRtlLanguage,
  deviceLanguage,
  applyDirectionForLanguage,
} from './languages';
export { LanguageContext, LanguageProvider, useLanguage, setActiveLanguage };
