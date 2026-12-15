// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/** Label on the left, control on the right (the Settings cards' form rows). */
export function SettingRow({ label, children, className, dense }: { label: string; children: ReactNode; className?: string; /** Shorter rows (small cards). */ dense?: boolean }) {
  return (
    <div className={`flex ${dense ? 'min-h-[1.65rem]' : 'min-h-[1.9rem]'} items-center justify-between gap-[0.8rem] text-[0.76rem] ${className ?? ''}`}>
      <span className="shrink-0 text-ink">{label}</span>
      {children}
    </div>
  );
}
