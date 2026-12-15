// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';

/** One group of extra settings in a dialog (Create VM, Create Container): a title that opens and closes its fields. */
export function OptionsSection({
  title,
  summary,
  error,
  children,
}: {
  title: string;
  /** What is set inside, shown beside the title while closed. */
  summary?: string;
  /** A field inside has an error: stay open so it can be read. */
  error?: boolean;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  const open = opened || !!error;
  const id = useId();
  return (
    <section className="border-t border-line sm:col-span-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpened(!open)}
        className="flex w-full flex-nowrap items-center gap-[0.6rem] py-[0.6rem] text-left text-[0.84rem] text-white hover:text-brand-2"
      >
        <ChevronDown
          className={`h-[0.95rem] w-[0.95rem] shrink-0 text-ink-2 transition-transform ${open ? '' : '-rotate-90'}`}
        />
        <span className="shrink-0 font-medium">{title}</span>
        {!open && summary && (
          <span className="min-w-0 truncate text-[0.76rem] text-ink-2">{summary}</span>
        )}
      </button>
      {open && (
        <div
          id={id}
          className="grid grid-cols-1 gap-x-[1rem] gap-y-[0.8rem] pb-[0.9rem] sm:grid-cols-2"
        >
          {children}
        </div>
      )}
    </section>
  );
}
