// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useEffect } from 'react';
import { feedbackStore } from '../use-feedback';
import { t } from '@/lib/i18n';

/** Error or success line under the stats row, with Dismiss. */
export function FeedbackBar({ error, notice, onDismiss }: { error?: string; notice?: string; onDismiss: () => void }) {
  // While a bar is on screen it is the place messages appear (the toast stays hidden); leaving the page clears them.
  useEffect(() => {
    feedbackStore.addBar();
    return () => {
      feedbackStore.removeBar();
      feedbackStore.dismiss();
    };
  }, []);
  if (!error && !notice) return null;
  return (
    <p role={error ? 'alert' : 'status'} className={`flex items-center justify-between gap-[1rem] rounded-[0.4rem] border px-[0.8rem] py-[0.3rem] text-[0.78rem] ${error ? 'border-red/30 bg-red/10 text-red' : 'border-brand/30 bg-brand/10 text-link'}`}>
      <span className="min-w-0 truncate" title={error ?? notice}>
        {error ?? notice}
      </span>
      <button type="button" onClick={onDismiss} className="shrink-0 text-ink-2 hover:text-white">
        {t('Dismiss')}
      </button>
    </p>
  );
}
