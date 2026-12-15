// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import '@xterm/xterm/css/xterm.css';
import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import { Copy, Eraser, Maximize, Minus, Play, Plus, RotateCw, X } from 'lucide-react';
import { TerminalKeys } from '@/components/terminal/terminal-keys';
import { wsOrigin } from '@/lib/ws-origin';
import { openRemoteStreamUrl } from '@/lib/remote-stream';
import { useActiveServer } from '@/features/connect/active-server-context';
import { serverAwareApi } from '@/lib/server-aware-api';
import { passImeKeys } from '@/components/terminal/ime-keys';
import { t as tr } from '@/lib/i18n';

type State = { kind: 'connecting' } | { kind: 'open' } | { kind: 'ended'; message: string };

export type TerminalHandle = { runCommand: (cmd: string) => void; typeCommand: (cmd: string) => void };

/** The terminal of Settings › Terminal: the server's shell, or the tmux session named in `tmux` (attached, or made). */
export const TerminalPanel = forwardRef<TerminalHandle, { tmux?: string | null }>(({ tmux = null }, ref) => {
  const { activeId, activeServer, isRemote } = useActiveServer();
  // Capture target identity at mount so a running shell is permanently bound to this server.
  const pinnedTargetRef = useRef({ id: activeId, name: activeServer.name, isRemote });
  const pinned = pinnedTargetRef.current;

  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ kind: 'connecting' });
  const [inputVal, setInputVal] = useState('');
  const [serverName, setServerName] = useState(pinned.isRemote ? pinned.name : 'Local Server');
  /** Bumping this starts a fresh shell session. */
  const [session, setSession] = useState(0);
  const [fontSize, setFontSize] = useState(14);
  const [copied, setCopied] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const termRef = useRef<import('@xterm/xterm').Terminal | null>(null);
  const fitRef = useRef<import('@xterm/addon-fit').FitAddon | null>(null);
  const closeRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (pinned.isRemote) {
      setServerName(pinned.name);
      return;
    }
    serverAwareApi<{ name: string }[]>(pinned.id, '/server/servers')
      .then((d) => d[0] && setServerName(d[0].name))
      .catch(() => undefined);
  }, [pinned.id, pinned.isRemote, pinned.name]);
  // Font size changes apply to the live terminal; the PTY learns its new size from the resize observer.
  useEffect(() => {
    if (!termRef.current) return;
    termRef.current.options.fontSize = fontSize;
    fitRef.current?.fit();
  }, [fontSize]);

  /** Everything in the scrollback, as text. */
  const copyOutput = () => {
    const t = termRef.current;
    if (!t) return;
    const b = t.buffer.active;
    const lines: string[] = [];
    for (let i = 0; i < b.length; i++) lines.push(b.getLine(i)?.translateToString(true) ?? '');
    void navigator.clipboard?.writeText(lines.join('\n').replace(/\n+$/, '\n')).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  
  const sendCommandRef = useRef<(cmd: string) => void>(() => {});
  /** Raw input, as if typed (the key row for phones). */
  const sendRawRef = useRef<(data: string) => void>(() => {});
  /** Ctrl is armed: the next typed letter goes out as Ctrl+letter. */
  const ctrlRef = useRef(false);
  const [ctrl, setCtrl] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => ({
    runCommand: (cmd: string) => {
      if (sendCommandRef.current) {
        sendCommandRef.current(cmd);
      }
    },
    // A command with a part to fill in (<service>): into the input line, not run.
    typeCommand: (cmd: string) => {
      setInputVal(cmd);
      const at = cmd.indexOf('<');
      setTimeout(() => {
        inputRef.current?.focus();
        if (at >= 0) inputRef.current?.setSelectionRange(at, cmd.indexOf('>', at) + 1 || cmd.length);
      }, 0);
    },
  }));

  const mode = tmux ? 'tmux' : 'shell';

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    setState({ kind: 'connecting' });
    void (async () => {
      const [{ Terminal }, { FitAddon }] = await Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit')]);
      if (disposed || !host.current) return;
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize,
        theme: { background: '#000000', foreground: '#d7e3f4', cursor: '#4fbffd', selectionBackground: '#1e3a8a' },
        linkHandler: { activate: (_e, uri) => window.open(uri, '_blank', 'noopener') },
      });
      const fit = new FitAddon();
      term.loadAddon(fit);
      term.open(host.current);
      passImeKeys(term);
      fit.fit();
      termRef.current = term;
      fitRef.current = fit;

      const q = new URLSearchParams({ mode, ...(tmux ? { session: tmux } : {}), cols: String(term.cols), rows: String(term.rows) });
      let wsUrl = `${wsOrigin()}/api/v1/ai-agents/terminal?${q}`;
      if (pinned.isRemote) {
        try {
          const base = await openRemoteStreamUrl(
            pinned.id,
            'terminal',
            tmux ? { mode: 'tmux', session: tmux } : { mode: 'shell' },
          );
          wsUrl = `${base}&${new URLSearchParams({ cols: String(term.cols), rows: String(term.rows) })}`;
        } catch (err) {
          term.dispose();
          if (!disposed) {
            setState({
              kind: 'ended',
              message: err instanceof Error ? err.message : tr('Could not open remote terminal stream.'),
            });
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
      closeRef.current = () => ws.close();
      
      sendRawRef.current = (data: string) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'in', d: data }));
      };
      sendCommandRef.current = (cmd: string) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ t: 'in', d: cmd + '\n' }));
          term.focus();
        }
      };

      ws.onopen = () => {
        setState({ kind: 'open' });
        term.focus();
      };
      ws.onmessage = (e) => {
        if (typeof e.data !== 'string') return term.write(new Uint8Array(e.data as ArrayBuffer));
        const m = JSON.parse(e.data) as { t: string; code?: number | null; message?: string };
        if (m.t === 'exit') setState({ kind: 'ended', message: m.code === 0 ? tr('Finished.') : tr('Ended (exit code {v1}).', { v1: m.code ?? '?' }) });
        if (m.t === 'error') setState({ kind: 'ended', message: m.message ?? tr('The terminal failed.') });
      };
      ws.onclose = () => {
        // Translated here, not in the updater: React runs updaters as part of a hook, where t() may not read the language.
        const message = tr('Disconnected.');
        setState((s) => (s.kind === 'ended' ? s : { kind: 'ended', message }));
      };
      const input = term.onData((d) => {
        if (ws.readyState !== WebSocket.OPEN) return;
        if (ctrlRef.current && /^[a-z@[\\\]^_]$/i.test(d)) {
          ctrlRef.current = false;
          setCtrl(false);
          return ws.send(JSON.stringify({ t: 'in', d: String.fromCharCode(d.toUpperCase().charCodeAt(0) & 0x1f) }));
        }
        ws.send(JSON.stringify({ t: 'in', d }));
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
        termRef.current = null;
      };
    })();
    return () => {
      disposed = true;
      cleanup();
    };
    // The font size is applied to the live terminal above; only a new session reconnects.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [session, tmux]);

  const handleRun = () => {
    if (inputVal.trim()) {
      sendCommandRef.current(inputVal);
      setInputVal('');
    }
  };

  const tool = 'flex shrink-0 flex-nowrap items-center gap-1.5 rounded border border-line-strong px-2 py-1.5 text-xs font-medium text-ink-3 transition-colors hover:bg-white/5 hover:text-white';

  return (
    <div ref={frame} className="flex-1 flex flex-col bg-black rounded-lg border border-line overflow-hidden relative shadow-lg max-lg:h-[34rem] max-lg:w-full max-lg:min-w-0 max-lg:flex-none">
      <div className="flex flex-nowrap items-center justify-between gap-2 overflow-x-auto no-scrollbar p-2 border-b border-line bg-[#020a14]">
        <div className="flex shrink-0 flex-nowrap items-center">
          <div className="flex flex-nowrap items-center gap-2 px-3 py-1.5 bg-black/40 rounded-t-lg border-b-2 border-brand text-sm font-medium text-white">
            <span className={`h-2 w-2 rounded-full ${state.kind === 'open' ? 'bg-green' : state.kind === 'connecting' ? 'bg-amber' : 'bg-red'}`} />
            {tmux ? `tmux · ${tmux}` : serverName}
            <button type="button" aria-label={tr('End session')} title={tmux ? tr('Leave the session (it keeps running)') : tr('End this session')} disabled={state.kind !== 'open'} onClick={() => closeRef.current()} className="ml-2 text-ink-3 hover:text-white disabled:opacity-40">
              <X className="h-3 w-3" />
            </button>
          </div>
          <button type="button" aria-label={tr('New session')} title={tr('Start a fresh session')} onClick={() => setSession((n) => n + 1)} className="ml-2 rounded p-1.5 text-ink-3 hover:bg-white/5 hover:text-white">
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <div className="flex shrink-0 flex-nowrap items-center gap-2 pr-2">
          <button type="button" onClick={copyOutput} className={tool}>
            <Copy className="h-3.5 w-3.5" /> {copied ? tr('Copied') : tr('Copy Output')}
          </button>
          <button
            type="button"
            onClick={() => {
              termRef.current?.clear();
              termRef.current?.focus();
            }}
            className={tool}
          >
            <Eraser className="h-3.5 w-3.5" /> {tr('Clear')}
          </button>
          <button type="button" aria-label={tr('Smaller text')} title={tr('Smaller text')} onClick={() => setFontSize((f) => Math.max(10, f - 1))} className={tool}>
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button type="button" aria-label={tr('Larger text')} title={tr('Larger text')} onClick={() => setFontSize((f) => Math.min(22, f + 1))} className={tool}>
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button type="button" aria-label={tr('Full screen')} title={tr('Full screen')} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen())} className={tool}>
            <Maximize className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 p-2 relative overflow-hidden">
        {state.kind === 'connecting' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 backdrop-blur-sm text-ink-3">
            {tr('Connecting to host...')}
          </div>
        )}
        {state.kind === 'ended' && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/80 text-red-400 backdrop-blur-sm">
            {state.message}
            <button type="button" onClick={() => setSession((n) => n + 1)} className="flex items-center gap-2 rounded-lg border border-line-strong px-4 py-2 text-sm text-white hover:bg-white/5">
              <RotateCw className="h-4 w-4" /> {tr('Reconnect')}
            </button>
          </div>
        )}
        <div ref={host} className="w-full h-full" />
      </div>

      <TerminalKeys
        className="border-t border-line bg-[#020a14] px-2 pt-2 lg:hidden"
        disabled={state.kind !== 'open'}
        ctrl={ctrl}
        onCtrl={(on) => {
          ctrlRef.current = on;
          setCtrl(on);
          termRef.current?.focus();
        }}
        send={(d) => sendRawRef.current(d)}
      />
      <div className="p-3 max-lg:p-2 border-t border-line max-lg:border-t-0 bg-[#020a14] flex flex-nowrap items-center gap-3 max-lg:gap-2">
        <input
          ref={inputRef}
          type="text"
          value={inputVal}
          onChange={e => setInputVal(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleRun()}
          placeholder={tr('Type a command... (e.g. docker ps, top, df -h)')}
          className="min-w-0 flex-1 bg-black border border-line-strong rounded-lg px-4 max-lg:px-3 py-2 text-sm text-white placeholder:text-ink-3 focus:outline-none focus:border-brand"
        />
        <div className="flex items-center gap-2">
          <button onClick={handleRun} className="flex flex-nowrap items-center gap-2 px-6 max-lg:px-4 py-2 bg-brand hover:bg-brand-light text-white rounded-lg text-sm font-medium transition-colors shadow-[0_0_15px_rgba(37,99,235,0.3)]">
            <Play className="w-4 h-4 fill-current" />
            {tr('Run')}
          </button>
        </div>
      </div>
    </div>
  );
});
TerminalPanel.displayName = 'TerminalPanel';
