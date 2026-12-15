// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronDown, Globe } from 'lucide-react';
import { LANGUAGES, chooseLanguage, t } from '@/lib/i18n';

/** Language picker of the sign-in pages: the choice is kept in this browser and the page loads again in it. */
export function LanguageSelect({ current, className }: { current: string; className?: string }) {
  return (
    <label className={`relative inline-flex items-center gap-[0.55rem] text-[1rem] text-ink ${className ?? ''}`} suppressHydrationWarning>
      <Globe className="h-[1.3rem] w-[1.3rem]" strokeWidth={1.6} />
      <select
        aria-label={t('Language')}
        value={current}
        onChange={(e) => chooseLanguage(e.target.value)}
        className="cursor-pointer appearance-none bg-transparent pr-[1.6rem] outline-none"
        suppressHydrationWarning
      >
        {Object.entries(LANGUAGES).map(([code, name]) => (
          <option key={code} value={code} className="bg-panel">
            {name.replace(/ \(.*\)$/, '')}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 h-[1rem] w-[1rem]" strokeWidth={1.8} />
    </label>
  );
}
