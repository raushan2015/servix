// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { X } from 'lucide-react';
import type { ReactNode } from 'react';

/** One entry of a list in Create VM / Edit VM (a disk, a network card, a graphics card…), with a button that takes it out. */
export function ItemRow({ title, removeLabel, onRemove, children }: { title: ReactNode; removeLabel: string; onRemove: () => void; children: ReactNode }) {
  return (
    <div className="rounded-[0.4rem] border border-line bg-panel-2/40 px-[0.7rem] pt-[0.45rem] pb-[0.7rem] sm:col-span-2">
      <div className="mb-[0.4rem] flex flex-nowrap items-center gap-[0.6rem]">
        <span className="min-w-0 flex-1 truncate text-[0.78rem] text-white">{title}</span>
        <button type="button" aria-label={removeLabel} title={removeLabel} onClick={onRemove} className="shrink-0 text-ink-2 hover:text-red">
          <X className="h-[0.95rem] w-[0.95rem]" />
        </button>
      </div>
      <div className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.6rem] sm:grid-cols-2">{children}</div>
    </div>
  );
}
