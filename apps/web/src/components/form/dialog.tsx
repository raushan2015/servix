// Author: RAUSHAN KUMAR CHAUDHARY
'use client';
/* oxlint-disable jsx-a11y/no-noninteractive-element-interactions, jsx-a11y/click-events-have-key-events -- backdrop click-to-close on <dialog>; Esc covers keyboard users */

import { X } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { t } from '@/lib/i18n';

/**
 * Modal built on <dialog>: native focus trap, Esc to close, inert background.
 * Mount it only while open (`{open && <Dialog …/>}`).
 *
 * Its lower right corner can be dragged to make it larger (a terminal, a long
 * table); a double click there puts it back. Nothing of that is stored.
 */
export function Dialog({
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = '34rem',
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const drag = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const grab = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, w: r.width, h: r.height };
  };
  const pull = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    // The dialog stays in the middle of the screen: it grows on both sides, so the corner follows the pointer at twice the distance.
    setSize({ w: Math.min(window.innerWidth - 16, Math.max(320, d.w + 2 * (e.clientX - d.x))), h: Math.min(window.innerHeight - 16, Math.max(200, d.h + 2 * (e.clientY - d.y))) });
  };
  const drop = () => {
    drag.current = null;
  };
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    // Focus the field marked data-autofocus (WAI-ARIA dialog pattern); otherwise the browser picks the first control.
    d?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => d?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // Click on the backdrop closes; keyboard users close with Esc (onCancel above).
      onClick={(e) => e.target === ref.current && onClose()}
      data-stretched={size ? '' : undefined}
      className="m-auto max-h-[90dvh] max-w-[calc(100vw-1rem)] data-stretched:max-h-[calc(100dvh-1rem)] rounded-[0.75rem] border border-line-strong bg-[#0a1a30] p-0 text-ink shadow-2xl shadow-black/70 backdrop:bg-[#020b18]/75 backdrop:backdrop-blur-[2px]"
      style={size ? { width: size.w, height: size.h } : { width }}
    >
      <div className={size ? 'flex h-full flex-col' : 'flex max-h-[90dvh] flex-col'}>
        <header className="flex flex-nowrap items-start justify-between gap-[0.8rem] border-b border-line px-[1.4rem] pt-[1.2rem] pb-[1rem] max-lg:px-[1rem]">
          <div className="min-w-0">
            <h2 className="text-[1.15rem] font-semibold text-white">{title}</h2>
            {subtitle && <p className="mt-[0.2rem] text-[0.82rem] text-ink-2">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t('Close')} className="shrink-0 text-ink-2 hover:text-white">
            <X className="h-[1.1rem] w-[1.1rem]" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-[1.4rem] py-[1.2rem] scrollbar-thin max-lg:overflow-x-auto max-lg:px-[1rem] max-lg:[overflow-wrap:anywhere]">{children}</div>
        {footer && <footer className="flex justify-end gap-[0.6rem] border-t border-line px-[1.4rem] py-[0.9rem] max-lg:flex-wrap max-lg:px-[1rem]">{footer}</footer>}
      </div>
      <button
        type="button"
        tabIndex={-1}
        aria-label={t('Stretch this window')}
        title={t('Drag to stretch this window. Double-click to put it back.')}
        onPointerDown={grab}
        onPointerMove={pull}
        onPointerUp={drop}
        onPointerCancel={drop}
        onDoubleClick={() => setSize(null)}
        className="absolute right-[0.15rem] bottom-[0.15rem] h-[0.9rem] w-[0.9rem] cursor-nwse-resize rounded-[0.2rem] border-r-2 border-b-2 border-ink-2/60 hover:border-brand max-lg:hidden"
      />
    </dialog>
  );
}
