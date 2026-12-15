// Author: RAUSHAN KUMAR CHAUDHARY
'use client';


import { t, tk } from '@/lib/i18n';
const KEYS: [string, string, string][] = [
  [tk('Esc'), '\x1b', tk('Escape')],
  [tk('Tab'), '\t', tk('Tab')],
  ['↑', '\x1b[A', tk('Up')],
  ['↓', '\x1b[B', tk('Down')],
  ['←', '\x1b[D', tk('Left')],
  ['→', '\x1b[C', tk('Right')],
  ['^C', '\x03', tk('Ctrl+C (stop)')],
  ['^D', '\x04', tk('Ctrl+D (end)')],
  ['|', '|', tk('Pipe')],
  ['/', '/', tk('Slash')],
  ['-', '-', tk('Dash')],
  ['~', '~', tk('Tilde')],
];

/**
 * The keys a phone keyboard does not have, for a terminal: Esc, Tab, arrows,
 * Ctrl (arms the next letter), and the usual shell characters. One row that
 * scrolls sideways.
 */
export function TerminalKeys({ send, ctrl, onCtrl, disabled, className }: { send: (data: string) => void; ctrl: boolean; onCtrl: (on: boolean) => void; disabled?: boolean; className?: string }) {
  const key = 'h-[2rem] min-w-[2.4rem] shrink-0 rounded-[0.35rem] border border-line-strong bg-field px-[0.55rem] font-mono text-[0.76rem] text-ink active:bg-brand/30 disabled:opacity-40';
  return (
    <div role="toolbar" aria-label={t('Terminal keys')} className={`scrollbar-none flex flex-nowrap gap-[0.35rem] overflow-x-auto ${className ?? ''}`}>
      <button type="button" disabled={disabled} aria-pressed={ctrl} title={t('Ctrl: then type a letter')} onClick={() => onCtrl(!ctrl)} className={`${key} ${ctrl ? 'border-brand bg-brand/30 text-white' : ''}`}>
        {t('Ctrl')}
      </button>
      {KEYS.map(([label, data, title]) => (
        // Keep the keyboard open: the button must not take the focus from the terminal.
        <button key={label} type="button" disabled={disabled} title={t(title)} aria-label={t(title)} onMouseDown={(e) => e.preventDefault()} onClick={() => send(data)} className={key}>
          {t(label)}
        </button>
      ))}
    </div>
  );
}
