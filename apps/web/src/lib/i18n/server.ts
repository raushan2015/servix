// Author: RAUSHAN KUMAR CHAUDHARY
import { cookies } from 'next/headers';
import type { Dictionary } from './context';
import { LANGUAGE_COOKIE, isLanguage } from './languages';

/** The language of this request: the browser's choice, or English. */
export async function requestLanguage(): Promise<string> {
  const code = (await cookies()).get(LANGUAGE_COOKIE)?.value;
  return isLanguage(code) ? code : 'en';
}

/** The texts of a language. English needs none: every key is its own text. */
export async function loadDictionary(language: string): Promise<Dictionary> {
  if (language === 'en' || !isLanguage(language)) return null;
  try {
    return ((await import(`../../locales/${language}.json`)) as { default: Record<string, string> }).default;
  } catch {
    return null;
  }
}
