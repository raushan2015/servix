// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

export type Tone = 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'purple';

const DOT: Record<Tone, string> = { green: 'bg-green', amber: 'bg-amber', red: 'bg-red', blue: 'bg-blue', gray: 'bg-subtle', purple: 'bg-purple' };
const TEXT: Record<Tone, string> = { green: 'text-green', amber: 'text-amber', red: 'text-red', blue: 'text-blue', gray: 'text-muted', purple: 'text-purple' };

/** Coloured dot with an optional label in the same colour ("● Running"). */
export function StatusDot({ tone, children, className }: { tone: Tone; children?: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-[0.4rem] ${TEXT[tone]} ${className ?? ''}`}>
      <span className={`h-[0.55rem] w-[0.55rem] shrink-0 rounded-full ${DOT[tone]}`} />
      {children}
    </span>
  );
}

/** Small rounded label ("LTS", "Default", "Enabled"). */
export function Badge({ tone, children, solid }: { tone: Tone; children: ReactNode; solid?: boolean }) {
  const s: Record<Tone, string> = {
    green: solid ? 'border-green/50 bg-[#0d5a31] text-green' : 'border-green/40 bg-green/10 text-green',
    amber: 'border-amber/40 bg-amber/10 text-amber',
    red: solid ? 'border-red/60 bg-[#6b1426] text-[#ff8a9a]' : 'border-red/40 bg-red/10 text-red',
    blue: 'border-brand/50 bg-brand/15 text-[#6cb4ff]',
    gray: 'border-line-strong bg-white/5 text-ink-2',
    purple: 'border-purple/40 bg-purple/10 text-purple',
  };
  return <span className={`inline-flex h-[1.3rem] items-center rounded-[0.25rem] border px-[0.4rem] text-[0.68rem] whitespace-nowrap ${s[tone]}`}>{children}</span>;
}
