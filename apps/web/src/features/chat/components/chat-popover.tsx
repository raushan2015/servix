// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

export const menuItem =
  'flex w-full items-center gap-[0.6rem] rounded-[0.35rem] px-[0.7rem] py-[0.5rem] text-left text-[0.82rem] text-ink hover:bg-white/5 disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent';

/** A trigger with a small menu that closes on outside click, Esc, or picking an item. */
export function ChatPopover({
  trigger,
  children,
  up = false,
  align = 'left',
  width = '15rem',
  className,
}: {
  trigger: (p: { open: boolean; toggle: () => void }) => ReactNode;
  children: (close: () => void) => ReactNode;
  up?: boolean;
  align?: 'left' | 'right';
  width?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) =>
      ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={ref} className={`relative ${className ?? ''}`}>
      {trigger({ open, toggle: () => setOpen((o) => !o) })}
      {open && (
        <div
          role="menu"
          className={`absolute z-40 max-h-[20rem] overflow-y-auto rounded-[0.5rem] border border-line-strong bg-[#0a1a30] p-[0.3rem] shadow-2xl shadow-black/60 scrollbar-thin ${up ? 'bottom-full mb-[0.4rem]' : 'top-full mt-[0.4rem]'} ${align === 'right' ? 'right-0' : 'left-0'}`}
          style={{ width }}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
