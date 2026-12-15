// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { t } from '@/lib/i18n';

type Side = 'left' | 'right';
interface Base {
  /** The element's own inline style before it was first stretched. */
  css: string;
  /** How far it has been pulled out to the left, in pixels. */
  shift: number;
}

const MIN_W = 140;
const MIN_H = 70;
const BOXES = new Set(['SECTION', 'DIV', 'ASIDE', 'NAV', 'ARTICLE']);
const grip = 'pointer-events-auto fixed z-[60] h-[0.9rem] w-[0.9rem] rounded-[0.2rem] border border-brand/70 bg-[#0a1a30]/90 opacity-70 shadow-[0_0_0.5rem_rgba(30,107,255,0.5)] hover:opacity-100';

/**
 * Every box of a page (a card, a panel, the rail on the right) can be pulled
 * larger by its lower corners, to read what does not fit in it: tabs cut off
 * at the edge, a long table, a narrow form. The stretched box lies over its
 * neighbours; nothing is stored — a double click on the corner, another page
 * or a reload puts it back. Desktop with a mouse only: on a phone a page is
 * one column already.
 */
export function StretchPanels() {
  const pathname = usePathname();
  const [box, setBox] = useState<DOMRect | null>(null);
  const hovered = useRef<HTMLElement | null>(null);
  const touched = useRef(new Map<HTMLElement, Base>());
  const drag = useRef<{ el: HTMLElement; side: Side; x: number; y: number; w: number; h: number; shift: number } | null>(null);

  const reset = (el: HTMLElement) => {
    const base = touched.current.get(el);
    if (!base) return;
    el.style.cssText = base.css;
    el.removeAttribute('data-stretched');
    touched.current.delete(el);
  };

  // Another page: what was stretched on the last one goes back (the shell's own boxes stay mounted).
  useEffect(() => {
    const all = touched.current;
    return () => {
      for (const el of all.keys()) reset(el);
      hovered.current = null;
      setBox(null);
    };
  }, [pathname]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem) and (pointer: fine)');
    let frame = 0;
    const place = () => setBox(hovered.current?.isConnected ? hovered.current.getBoundingClientRect() : null);
    const onMove = (e: PointerEvent) => {
      if (drag.current || !desktop.matches) return;
      const target = e.target as Element | null;
      if (target?.closest('[data-stretch-grip]')) return;
      const el = target?.closest<HTMLElement>('main .rounded-card') ?? null;
      const ok = el && BOXES.has(el.tagName) && el.offsetWidth >= MIN_W && el.offsetHeight >= MIN_H ? el : null;
      if (ok === hovered.current) return;
      hovered.current = ok;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    const hide = () => {
      if (drag.current) return;
      hovered.current = null;
      setBox(null);
    };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('scroll', hide, { passive: true, capture: true });
    window.addEventListener('resize', hide);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('scroll', hide, { capture: true });
      window.removeEventListener('resize', hide);
    };
  }, []);

  const start = (side: Side) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    const el = hovered.current;
    if (!el) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    if (!touched.current.has(el)) touched.current.set(el, { css: el.style.cssText, shift: 0 });
    drag.current = { el, side, x: e.clientX, y: e.clientY, w: r.width, h: r.height, shift: touched.current.get(el)!.shift };
  };
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const w = Math.max(MIN_W, d.w + (d.side === 'right' ? e.clientX - d.x : d.x - e.clientX));
    const h = Math.max(MIN_H, d.h + e.clientY - d.y);
    const base = touched.current.get(d.el)!;
    // Pulled by its left corner the box grows to the left: it is moved out of its place by what it gained.
    if (d.side === 'left') base.shift = d.shift + (w - d.w);
    const s = d.el.style;
    s.width = `${w}px`;
    s.height = `${h}px`;
    s.minWidth = '0';
    s.maxWidth = 'none';
    s.maxHeight = 'none';
    s.flex = '0 0 auto';
    s.alignSelf = 'start';
    s.justifySelf = 'start';
    s.marginLeft = `${-base.shift}px`;
    s.zIndex = '30';
    if (getComputedStyle(d.el).position === 'static') s.position = 'relative';
    s.boxShadow = '0 1rem 3rem rgba(0, 0, 0, 0.6)';
    d.el.setAttribute('data-stretched', '');
    setBox(d.el.getBoundingClientRect());
  };
  const end = () => {
    drag.current = null;
  };
  const back = () => {
    if (!hovered.current) return;
    reset(hovered.current);
    setBox(hovered.current.getBoundingClientRect());
  };

  if (!box) return null;
  const top = box.bottom - 11;
  const title = 'Drag to stretch this box. Double-click to put it back.';
  return (
    <>
      <button type="button" data-stretch-grip aria-label={t('Stretch this box to the left')} title={title} onPointerDown={start('left')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onDoubleClick={back} className={`${grip} cursor-nesw-resize`} style={{ top, left: box.left - 4 }} />
      <button type="button" data-stretch-grip aria-label={t('Stretch this box to the right')} title={title} onPointerDown={start('right')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onDoubleClick={back} className={`${grip} cursor-nwse-resize`} style={{ top, left: box.right - 11 }} />
    </>
  );
}
