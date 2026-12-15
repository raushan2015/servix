// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export const menuItem = 'flex w-full items-center gap-[0.55rem] px-[0.8rem] py-[0.45rem] text-left text-[0.8rem] text-ink hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40';

const GAP = 5;
const EDGE = 8;
const HIDDEN: CSSProperties = { top: 0, left: 0, visibility: 'hidden' };

/**
 * A button that opens a small menu next to it; closes on outside click or Esc.
 * The menu is placed on the screen itself (not inside the card), so a table that
 * clips or scrolls its rows cannot cut it off; it opens upwards when there is no room below.
 */
export function MenuButton({
  label,
  trigger,
  children,
  className,
  wrapperClassName = 'relative',
  menuClassName = 'min-w-[12rem]',
  align = 'right',
  up,
  disabled,
}: {
  label: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  className?: string;
  wrapperClassName?: string;
  menuClassName?: string;
  align?: 'left' | 'right';
  /** Prefer opening above the button (near the bottom of a card). */
  up?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>(HIDDEN);
  const ref = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const position = useCallback(() => {
    const b = ref.current?.querySelector('button')?.getBoundingClientRect();
    const m = menu.current?.getBoundingClientRect();
    if (!b || !m) return;
    // The button was scrolled off the screen: nothing left to hang the menu on.
    if (b.bottom < 0 || b.top > window.innerHeight) return setOpen(false);
    const below = window.innerHeight - b.bottom - GAP - EDGE;
    const above = b.top - GAP - EDGE;
    const goUp = up ? above >= m.height || above > below : below < m.height && above > below;
    const top = goUp ? Math.max(EDGE, b.top - GAP - m.height) : Math.min(b.bottom + GAP, Math.max(EDGE, window.innerHeight - EDGE - m.height));
    const left = Math.min(Math.max(EDGE, align === 'right' ? b.right - m.width : b.left), Math.max(EDGE, window.innerWidth - EDGE - m.width));
    setPlace((p) => (p.top === top && p.left === left ? p : { top, left }));
  }, [up, align]);

  // Measured once the menu is in the page: its size decides whether it opens downwards or upwards.
  useLayoutEffect(() => {
    if (open) position();
  }, [open, position]);

  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    // The menu stays with its button while the page scrolls or the window changes size.
    document.addEventListener('mousedown', off);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    return () => {
      document.removeEventListener('mousedown', off);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
    };
  }, [open, position]);

  return (
    <div ref={ref} className={wrapperClassName}>
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={() => {
          setPlace(HIDDEN);
          setOpen((o) => !o);
        }}
        className={className}
      >
        {trigger}
      </button>
      {open && (
        <div ref={menu} role="menu" style={place} className={`scrollbar-thin fixed z-50 max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-[0.45rem] border border-line-strong bg-[#0a1a30] py-[0.3rem] shadow-xl shadow-black/50 ${menuClassName}`}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
