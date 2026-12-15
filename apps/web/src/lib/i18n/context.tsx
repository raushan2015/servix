// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { createContext, use, type ReactNode } from 'react';

/** The texts of one language: English wording → that language. null is English itself. */
export type Dictionary = Record<string, string> | null;

export const LanguageContext = createContext<Dictionary>(null);

/** The code of the language the panel is shown in ('en', 'ja', …). */
const LanguageCodeContext = createContext('en');
export const useLanguage = () => use(LanguageCodeContext);

/** What t() falls back to outside a render (a click handler, an effect): one browser shows one language. */
export const active: { dictionary: Dictionary } = { dictionary: null };

/** Around the whole panel (app/layout.tsx): gives every t() below it the dictionary of the chosen language. */
export function LanguageProvider({ language, dictionary, children }: { language: string; dictionary: Dictionary; children: ReactNode }) {
  if (typeof window !== 'undefined') active.dictionary = dictionary;
  return (
    <LanguageCodeContext value={language}>
      <LanguageContext value={dictionary}>{children}</LanguageContext>
    </LanguageCodeContext>
  );
}
