// Author: RAUSHAN KUMAR CHAUDHARY
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

/** One line of the password checklist (grey → green). */
export function PasswordRule({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={`flex items-center gap-[0.4rem] ${ok ? 'text-[#15803d]' : ''}`}>
      <Check className={`h-[0.75rem] w-[0.75rem] ${ok ? 'text-[#16a34a]' : 'text-[#8a94a6]'}`} strokeWidth={2.5} />
      {children}
    </li>
  );
}
