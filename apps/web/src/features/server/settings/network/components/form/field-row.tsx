// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/** Label on the left, control on the right. */
export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid grid-cols-[7.8rem_minmax(0,1fr)] items-center gap-[0.6rem] text-[0.76rem] text-ink">
      {label}
      {children}
    </label>
  );
}
