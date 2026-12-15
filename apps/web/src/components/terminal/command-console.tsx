// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ExecResult } from '@servix/types';
import { CornerDownLeft } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { t } from '@/lib/i18n';

interface Line {
  command: string;
  result?: ExecResult;
  error?: string;
}

/**
 * Command console: each line runs as one non-interactive shell command
 * (30–60 s limit). Shared by the container Terminal tab and the Files page.
 */
export function CommandConsole({ prompt, run, placeholder, className }: { prompt: string; run: (command: string) => Promise<ExecResult>; placeholder?: string; className?: string }) {
  const [lines, setLines] = useState<Line[]>([]);
  const [cmd, setCmd] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a Promise from scrollIntoView, which must not become the effect cleanup.
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [lines]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const command = cmd.trim();
    if (!command || busy) return;
    if (command === 'clear') {
      setLines([]);
      setCmd('');
      return;
    }
    setBusy(true);
    setCmd('');
    setHistory((h) => [command, ...h].slice(0, 50));
    setCursor(-1);
    setLines((l) => [...l, { command }]);
    try {
      const result = await run(command);
      setLines((l) => l.map((x, i) => (i === l.length - 1 ? { ...x, result } : x)));
    } catch (err) {
      setLines((l) => l.map((x, i) => (i === l.length - 1 ? { ...x, error: err instanceof Error ? err.message : 'Failed' } : x)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`flex min-h-0 flex-col rounded-[0.45rem] border border-line bg-[#020b18] font-mono text-[0.68rem] leading-[1.05rem] ${className ?? ''}`}>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-[0.55rem]">
        {!lines.length && <p className="text-muted">{placeholder ?? t('Type a command and press Enter. Each command runs on its own (no interactive programs).')}</p>}
        {lines.map((l, i) => (
          <div key={i}>
            <p>
              <span className="text-green">{prompt}</span> <span className="text-white">{l.command}</span>
            </p>
            {l.result && <pre className={`whitespace-pre-wrap ${l.result.exitCode ? 'text-amber' : 'text-ink'}`}>{l.result.output || (l.result.exitCode ? `exit ${l.result.exitCode}` : '')}</pre>}
            {l.error && <p className="text-red">{l.error}</p>}
            {!l.result && !l.error && <p className="text-muted">{t('running…')}</p>}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={onSubmit} className="flex items-center gap-[0.4rem] border-t border-line px-[0.55rem] py-[0.35rem]">
        <span className="text-green">{prompt}</span>
        <input
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && history.length) {
              e.preventDefault();
              const n = Math.min(cursor + 1, history.length - 1);
              setCursor(n);
              setCmd(history[n]!);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              const n = Math.max(cursor - 1, -1);
              setCursor(n);
              setCmd(n < 0 ? '' : history[n]!);
            }
          }}
          disabled={busy}
          aria-label={t('Command')}
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-white outline-none"
        />
        <CornerDownLeft className="h-[0.8rem] w-[0.8rem] text-muted" />
      </form>
    </div>
  );
}
