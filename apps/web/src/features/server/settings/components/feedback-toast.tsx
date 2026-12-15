// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { feedbackStore } from '../use-feedback';
import { t as tr } from '@/lib/i18n';

/** Shows action results on My Server pages that have no FeedbackBar of their own. Mounted once in the server layout. */
export function FeedbackToast() {
  const s = useSyncExternalStore(feedbackStore.subscribe, feedbackStore.snapshot, feedbackStore.snapshot);
  const pathname = usePathname();
  // A message belongs to the page it was raised on.
  useEffect(() => feedbackStore.dismiss, [pathname]);
  // Success fades by itself; errors stay until dismissed.
  useEffect(() => {
    if (!s.notice) return;
    const t = setTimeout(feedbackStore.dismiss, 7000);
    return () => clearTimeout(t);
  }, [s.notice]);
  if (s.bars > 0 || (!s.error && !s.notice)) return null;
  return (
    <div role={s.error ? 'alert' : 'status'} className={`fixed right-[1.2rem] bottom-[3rem] z-[60] flex max-w-[34rem] items-start gap-[1rem] rounded-[0.5rem] border px-[0.9rem] py-[0.6rem] text-[0.8rem] shadow-2xl shadow-black/60 ${s.error ? 'border-red/40 bg-[#2a0d16] text-red' : 'border-brand/40 bg-[#0a1e3d] text-link'}`}>
      <span className="min-w-0 break-words">{s.error ?? s.notice}</span>
      <button type="button" onClick={feedbackStore.dismiss} className="shrink-0 text-ink-2 hover:text-white">
        {tr('Dismiss')}
      </button>
    </div>
  );
}
