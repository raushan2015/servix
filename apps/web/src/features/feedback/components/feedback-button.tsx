// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { FeedbackDialog } from './feedback-dialog';

/** The top-bar button that opens Feedback. */
export function FeedbackButton({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('Feedback')} title={t('Feedback')} className="ml-[2.1rem] flex shrink-0 text-ink hover:text-white max-lg:ml-0">
        <MessageSquareText className="h-[1.3rem] w-[1.3rem]" strokeWidth={1.8} />
      </button>
      {open && <FeedbackDialog email={email} onClose={() => setOpen(false)} />}
    </>
  );
}
