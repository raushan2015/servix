// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Plus } from 'lucide-react';

/** "+ Add …" under a list in Create VM / Edit VM. */
export function AddRowButton({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="flex w-fit items-center gap-[0.35rem] text-[0.78rem] text-brand-2 hover:underline disabled:opacity-40 disabled:no-underline sm:col-span-2">
      <Plus className="h-[0.85rem] w-[0.85rem]" />
      {label}
    </button>
  );
}
