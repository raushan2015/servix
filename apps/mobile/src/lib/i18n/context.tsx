// Author: RAUSHAN KUMAR CHAUDHARY
import React, { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getDictionary, type Dictionary } from './dictionaries';
import { applyDirectionForLanguage, deviceLanguage, isLanguage } from './languages';

export const active: { language: string; dictionary: Dictionary } = {
  language: 'en',
  dictionary: null,
};

export function setActiveLanguage(code: string): void {
  const resolved = isLanguage(code) ? code : 'en';
  active.language = resolved;
  active.dictionary = getDictionary(resolved);
  applyDirectionForLanguage(resolved);
}

interface LanguageContextValue {
  language: string;
  dictionary: Dictionary;
  setLanguage: (code: string) => void;
}

export const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  dictionary: null,
  setLanguage: setActiveLanguage,
});

export function LanguageProvider({ initialLanguage, children }: { initialLanguage?: string; children: ReactNode }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const resolved =
    (chosen && isLanguage(chosen) ? chosen : null) ??
    (initialLanguage && isLanguage(initialLanguage) ? initialLanguage : null) ??
    deviceLanguage();

  useEffect(() => {
    setActiveLanguage(resolved);
  }, [resolved]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language: resolved,
      dictionary: getDictionary(resolved),
      setLanguage: (code: string) => {
        const next = isLanguage(code) ? code : 'en';
        setActiveLanguage(next);
        setChosen(next);
      },
    }),
    [resolved],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
