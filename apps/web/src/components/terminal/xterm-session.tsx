// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import '@xterm/xterm/css/xterm.css';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { passImeKeys } from './ime-keys';
import { t } from '@/lib/i18n';

export type XtermState = { kind: 'connecting' } | { kind: 'open' } | { kind: 'ended'; message: string };

export interface XtermHandle {
  /** Send raw input, as if typed. */
  send(data: string): void;
  /** The next typed letter is sent as Ctrl+letter (for keyboards without a Ctrl key). */
  armCtrl(on: boolean): void;
  focus(): void;
  clear(): void;
}

/**
 * A terminal on one of the API's terminal WebSockets (output = binary frames;
 * input = JSON {t:'in',d} | {t:'resize',cols,rows}; the server ends with
 * {t:'exit',code} or {t:'error',message}). Mount it once per session: a new
 * `url` or `key` starts a fresh one.
 */
export function XtermSession({
  url,
  fontSize = 13,
  background = '#020a14',
  className,
  onState,
  onCtrlUsed,
  ref,
}: {
  /** WebSocket URL without the size; cols and rows are added here. */
  url: string;
  fontSize?: number;
  background?: string;
  className?: string;
  onState: (s: XtermState) => void;
  /** The armed Ctrl was consumed by a key. */
  onCtrlUsed?: () => void;
  ref?: Ref<XtermHandle>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef<{ send: (d: string) => void; focus: () => void; clear: () => void } | null>(null);
  const ctrl = useRef(false);
  const callbacks = useRef({ onState, onCtrlUsed });
  callbacks.current = { onState, onCtrlUsed };

  useImperativeHandle(ref, () => ({
    send: (d) => live.current?.send(d),
    armCtrl: (on) => {
      ctrl.current = on;
    },
    focus: () => live.current?.focus(),
    clear: () => live.current?.clear(),
  }));

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    let ended = false;
    const set = (s: XtermState) => {
      if (disposed || ended) return;
      ended = s.kind === 'ended';
      callbacks.current.onState(s);
    };
    callbacks.current.onState({ kind: 'connecting' });
    void (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]);
      if (disposed || !host.current) return;
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize,
        theme: { background, foreground: '#d7e3f4', cursor: '#4fbffd', selectionBackground: '#1e3a8a' },
        linkHandler: { activate: (_e, uri) => window.open(uri, '_blank', 'noopener') },
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(host.current);
      passImeKeys(term);
      fit.fit();

      const ws = new WebSocket(`${url}${url.includes('?') ? '&' : '?'}${new URLSearchParams({ cols: String(term.cols), rows: String(term.rows) })}`);
      ws.binaryType = 'arraybuffer';
      const send = (d: string) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: 'in', d }));
      live.current = { send, focus: () => term.focus(), clear: () => term.clear() };
      ws.onopen = () => {
        set({ kind: 'open' });
        term.focus();
      };
      ws.onmessage = (e) => {
        if (typeof e.data !== 'string') return term.write(new Uint8Array(e.data as ArrayBuffer));
        const m = JSON.parse(e.data) as { t: string; code?: number | null; message?: string };
        if (m.t === 'exit') set({ kind: 'ended', message: m.code === 0 ? t('The session ended.') : t('The session ended (exit code {v1}).', { v1: m.code ?? '?' }) });
        if (m.t === 'error') set({ kind: 'ended', message: m.message ?? t('The terminal failed.') });
      };
      ws.onclose = (e) => set({ kind: 'ended', message: e.code === 1006 ? t('The terminal could not be reached. Sign in again, or check that it is still running.') : t('Disconnected.') });
      const input = term.onData((d) => {
        if (ctrl.current && /^[a-z@[\\\]^_]$/i.test(d)) {
          ctrl.current = false;
          callbacks.current.onCtrlUsed?.();
          return send(String.fromCharCode(d.toUpperCase().charCodeAt(0) & 0x1f));
        }
        send(d);
      });
      const observer = new ResizeObserver(() => {
        fit.fit();
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'resize', cols: term.cols, rows: term.rows }));
      });
      observer.observe(host.current);
      cleanup = () => {
        observer.disconnect();
        input.dispose();
        ws.close();
        term.dispose();
        live.current = null;
      };
    })();
    return () => {
      disposed = true;
      cleanup();
    };
    // The look is fixed for a session; only another address starts a new one.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  return <div ref={host} className={className} style={{ background }} />;
}
