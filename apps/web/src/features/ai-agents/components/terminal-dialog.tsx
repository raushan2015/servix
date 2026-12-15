// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import '@xterm/xterm/css/xterm.css';
import { useEffect, useRef, useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { passImeKeys } from '@/components/terminal/ime-keys';
import { useActiveServer } from '@/features/connect/active-server-context';
import { openRemoteStreamUrl } from '@/lib/remote-stream';
import { t } from '@/lib/i18n';

type State = { kind: 'connecting' } | { kind: 'open' } | { kind: 'ended'; message: string };

/**
 * A terminal on the server, as root (WebSocket /api/v1/ai-agents/terminal). mode "login" runs an AI agent's own
 * sign-in — the person completes it on the maker's page and pastes the code here; Servix never sees the login —
 * "tool" opens the agent itself, and "shell" a shell with every agent on its PATH.
 */
export function TerminalDialog({
  title,
  subtitle,
  mode,
  tool,
  onClose,
}: {
  title: string;
  subtitle?: string;
  mode: 'login' | 'tool' | 'shell';
  tool?: string;
  onClose: () => void;
}) {
  const { activeId, activeServer, isRemote, hasScope } = useActiveServer();
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ kind: 'connecting' });
  const requiredScope = mode === 'shell' ? 'terminal:access' : 'ai:agents';
  const permitted = !isRemote || hasScope(requiredScope);

  useEffect(() => {
    if (!permitted) {
      setState({ kind: 'ended', message: t('Required permission ({scope}) is not granted for this connected server.', { scope: requiredScope }) });
      return;
    }
    let disposed = false;
    let cleanup = () => {};
    void (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]);
      if (disposed || !host.current) return;
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: 13,
        theme: { background: '#020a14', foreground: '#d7e3f4', cursor: '#4fbffd', selectionBackground: '#1e3a8a' },
        // Sign-in pages print long URLs — make them clickable.
        linkHandler: { activate: (_e, uri) => window.open(uri, '_blank', 'noopener') },
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(host.current);
      passImeKeys(term);
      fit.fit();

      const q = new URLSearchParams({ mode, ...(tool ? { tool } : {}), cols: String(term.cols), rows: String(term.rows) });
      let wsUrl = `${location.origin.replace(/^http/, 'ws')}/api/v1/ai-agents/terminal?${q}`;
      if (isRemote) {
        try {
          const base = await openRemoteStreamUrl(activeId, 'terminal', {
            mode,
            ...(tool ? { tool } : {}),
          });
          wsUrl = `${base}&${new URLSearchParams({ cols: String(term.cols), rows: String(term.rows) })}`;
        } catch (err) {
          term.dispose();
          if (!disposed) {
            setState({ kind: 'ended', message: err instanceof Error ? err.message : t('Could not connect to remote terminal') });
          }
          return;
        }
      }
      if (disposed) {
        term.dispose();
        return;
      }
      const ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => {
        setState({ kind: 'open' });
        term.focus();
      };
      ws.onmessage = (e) => {
        if (typeof e.data !== 'string') return term.write(new Uint8Array(e.data as ArrayBuffer));
        const m = JSON.parse(e.data) as { t: string; code?: number | null; message?: string };
        if (m.t === 'exit') setState({ kind: 'ended', message: m.code === 0 ? t('Finished.') : t('Ended (exit code {v1}).', { v1: m.code ?? '?' }) });
        if (m.t === 'error') setState({ kind: 'ended', message: m.message ?? t('The terminal failed.') });
      };
      ws.onclose = () => {
        // Translated here, not in the updater: React runs updaters as part of a hook, where t() may not read the language.
        const message = t('Disconnected.');
        setState((s) => (s.kind === 'ended' ? s : { kind: 'ended', message }));
      };
      const input = term.onData((d) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: 'in', d })));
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
      };
    })();
    return () => {
      disposed = true;
      cleanup();
    };
  }, [activeId, isRemote, mode, permitted, requiredScope, tool]);

  return (
    <Dialog
      title={isRemote ? `${title} — ${activeServer.name}` : title}
      subtitle={subtitle}
      width="54rem"
      onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between gap-[1rem]">
          <span className="text-[0.74rem] text-ink-2">
            {state.kind === 'connecting' ? t('Connecting…') : state.kind === 'open' ? t('Connected to this server as root.') : state.message}
          </span>
          <button type="button" onClick={onClose} className="h-[2.1rem] rounded-[0.4rem] bg-brand-deep px-[1.1rem] text-[0.8rem] font-medium text-white hover:bg-brand">
            {state.kind === 'ended' ? t('Done') : t('Close')}
          </button>
        </div>
      }
    >
      <div ref={host} className="h-[24rem] w-full overflow-hidden rounded-[0.4rem] bg-[#020a14] p-[0.4rem] in-data-stretched:h-full" />
    </Dialog>
  );
}
