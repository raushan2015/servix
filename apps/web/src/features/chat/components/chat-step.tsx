// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatStep } from '@servix/types';
import { Ban, Check, ChevronRight, CircleAlert, Hourglass, LoaderCircle, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';

const RISK: Record<ChatStep['risk'], { label: string; cls: string }> = {
  read: { get label() { return t('looks'); }, cls: 'text-ink-2' },
  change: { get label() { return t('changes'); }, cls: 'text-brand-2' },
  irreversible: { get label() { return t('cannot be undone'); }, cls: 'text-amber' },
};

/** One command of an answer: what was asked for and why, how it was judged, what happened — and, while it waits, the yes and the no. */
export function ChatStepRow({ step, deciding, onDecide }: { step: ChatStep; deciding: boolean; onDecide?: (allow: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const failed = step.state === 'ran' && step.exitCode !== 0;
  const icon =
    step.state === 'running' ? <LoaderCircle className="h-[0.9rem] w-[0.9rem] animate-spin text-brand-2" />
    : step.state === 'waiting' ? <ShieldAlert className="h-[0.9rem] w-[0.9rem] text-amber" />
    : step.state === 'denied' ? <Ban className="h-[0.9rem] w-[0.9rem] text-ink-2" />
    : step.state === 'expired' ? <Hourglass className="h-[0.9rem] w-[0.9rem] text-ink-2" />
    : failed ? <CircleAlert className="h-[0.9rem] w-[0.9rem] text-red" />
    : <Check className="h-[0.9rem] w-[0.9rem] text-green" />;
  const note =
    step.state === 'running' ? t('running…')
    : step.state === 'waiting' ? t('waits for your approval')
    : step.state === 'denied' ? t('refused — not run')
    : step.state === 'expired' ? t('not approved — not run')
    : failed ? t('failed (exit {code})', { code: step.exitCode ?? '?' })
    : step.approved ? t('ran on your approval')
    : t('ran');
  const waiting = step.state === 'waiting';
  return (
    <div className={`rounded-[0.45rem] border ${waiting ? 'border-amber/50 bg-amber/5' : 'border-line bg-[#04101f]'}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} disabled={!step.output} className="flex w-full items-start gap-[0.5rem] px-[0.65rem] py-[0.45rem] text-left">
        <span className="mt-[0.2rem] shrink-0">{icon}</span>
        <span className="min-w-0 flex-1">
          <code className="block font-mono text-[0.78rem] leading-[1.15rem] break-all whitespace-pre-wrap text-ink">{step.command}</code>
          <span className="mt-[0.1rem] block text-[0.7rem] text-ink-2">
            {step.reason ? `${step.reason} · ` : ''}
            <span className={RISK[step.risk].cls}>{RISK[step.risk].label}</span> · {note}
          </span>
        </span>
        {step.output && <ChevronRight className={`mt-[0.2rem] h-[0.85rem] w-[0.85rem] shrink-0 text-ink-2 transition-transform ${open ? 'rotate-90' : ''}`} />}
      </button>
      {waiting && onDecide && (
        <div className="flex flex-wrap items-center gap-[0.5rem] border-t border-amber/30 px-[0.65rem] py-[0.5rem]">
          <button type="button" disabled={deciding} onClick={() => onDecide(true)} className="flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] bg-brand-deep px-[0.8rem] text-[0.78rem] font-medium text-white hover:bg-brand disabled:opacity-60">
            <Check className="h-[0.85rem] w-[0.85rem]" /> {t('Run it')}
          </button>
          <button type="button" disabled={deciding} onClick={() => onDecide(false)} className="flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] border border-line-strong px-[0.8rem] text-[0.78rem] text-ink hover:border-red/60 hover:text-red disabled:opacity-60">
            <X className="h-[0.85rem] w-[0.85rem]" /> {t('Do not run')}
          </button>
          <span className="text-[0.7rem] text-ink-2">{t('It runs exactly as shown, as root.')}</span>
        </div>
      )}
      {open && step.output && <pre className="scrollbar-thin max-h-[18rem] overflow-auto border-t border-line bg-[#020a14] px-[0.65rem] py-[0.5rem] font-mono text-[0.72rem] leading-[1.05rem] whitespace-pre-wrap text-ink-2">{step.output}</pre>}
    </div>
  );
}
