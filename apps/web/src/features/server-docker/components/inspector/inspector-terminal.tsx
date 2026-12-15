// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ContainerDetail } from '@servix/types';
import { Eraser, Maximize, RotateCw, SquareTerminal, TextCursorInput } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CommandConsole } from '@/components/terminal/command-console';
import { TerminalKeys } from '@/components/terminal/terminal-keys';
import { XtermSession, type XtermHandle, type XtermState } from '@/components/terminal/xterm-session';
import { wsOrigin } from '@/lib/ws-origin';
import { openRemoteStreamUrl } from '@/lib/remote-stream';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useExecContainer } from '../../api/actions/use-exec-container';
import { useOpenContainerShell } from '../../api/actions/use-open-container-shell';
import { t } from '@/lib/i18n';

type Gate = { kind: 'asking' } | { kind: 'ready' } | { kind: 'refused'; message: string };

/**
 * Terminal tab: an interactive shell inside the container (bash where the
 * image has it, else sh). "One command" keeps the older console, for images
 * whose shell cannot hold a terminal.
 */
export function InspectorTerminal({ c }: { c: ContainerDetail }) {
  const { activeId, isRemote, hasScope } = useActiveServer();
  const canConsole = !isRemote || hasScope('docker:console');
  const exec = useExecContainer();
  const openShell = useOpenContainerShell();
  const frame = useRef<HTMLDivElement>(null);
  const term = useRef<XtermHandle>(null);
  const [mode, setMode] = useState<'shell' | 'single'>('shell');
  const [gate, setGate] = useState<Gate>({ kind: 'asking' });
  const [remoteWsUrl, setRemoteWsUrl] = useState<string | null>(null);
  const [state, setState] = useState<XtermState>({ kind: 'connecting' });
  const [ctrl, setCtrl] = useState(false);
  /** Bumping this starts a fresh shell. */
  const [session, setSession] = useState(0);
  const ask = openShell.mutateAsync;

  // The password is asked for here, before the socket opens: a WebSocket cannot ask.
  // One request per session: an effect that runs twice (development) must not ask twice.
  const asked = useRef<{ key: string; answer: Promise<unknown> } | null>(null);
  useEffect(() => {
    if (mode !== 'shell') return;
    if (isRemote && !canConsole) {
      setRemoteWsUrl(null);
      setGate({
        kind: 'refused',
        message: t('Container console access (docker:console) is not granted for this connected server.'),
      });
      return;
    }
    let gone = false;
    const key = `${activeId}:${c.id}:${session}`;
    if (isRemote) {
      setRemoteWsUrl(null);
      setGate({ kind: 'asking' });
      void openRemoteStreamUrl(activeId, 'container_shell', { id: c.id, name: c.name }, true).then(
        (url) => {
          if (gone) return;
          setRemoteWsUrl(url);
          setGate({ kind: 'ready' });
        },
        (e: unknown) => {
          if (!gone) {
            setGate({
              kind: 'refused',
              message:
                e instanceof Error && e.message !== 'Cancelled'
                  ? e.message
                  : t('Confirm your password to open a terminal.'),
            });
          }
        },
      );
      return () => {
        gone = true;
      };
    }
    if (asked.current?.key !== key) {
      setGate({ kind: 'asking' });
      asked.current = { key, answer: ask({ id: c.id }) };
    }
    asked.current.answer.then(
      () => !gone && setGate({ kind: 'ready' }),
      (e: unknown) => !gone && setGate({ kind: 'refused', message: e instanceof Error && e.message !== 'Cancelled' ? e.message : t('Confirm your password to open a terminal.') }),
    );
    return () => {
      gone = true;
    };
  }, [activeId, ask, c.id, c.name, canConsole, isRemote, mode, session]);

  const tool = 'flex h-[1.7rem] shrink-0 flex-nowrap items-center gap-[0.3rem] rounded-[0.3rem] border border-line-strong px-[0.5rem] text-[0.68rem] text-ink hover:border-brand/60 disabled:opacity-40';
  const open = gate.kind === 'ready' && state.kind === 'open';
  const overlay = gate.kind === 'refused' ? gate.message : gate.kind === 'asking' ? 'Waiting for your password…' : state.kind === 'connecting' ? 'Connecting…' : state.kind === 'ended' ? state.message : null;

  return (
    <div ref={frame} className="flex min-h-0 flex-1 flex-col gap-[0.45rem] bg-panel">
      <div className="flex flex-nowrap items-center gap-[0.4rem] overflow-x-auto scrollbar-none">
        <span className="mr-auto flex shrink-0 flex-nowrap items-center gap-[0.35rem] text-[0.7rem] text-ink-2">
          <span className={`h-[0.45rem] w-[0.45rem] shrink-0 rounded-full ${mode === 'single' ? 'bg-subtle' : open ? 'bg-green' : state.kind === 'ended' || gate.kind === 'refused' ? 'bg-red' : 'bg-amber'}`} />
          <span>{mode === 'single' ? t('Single commands') : open ? t('Connected') : t('Offline')}</span>
        </span>
        {mode === 'shell' && (
          <>
            <button type="button" title={t('Start a fresh session')} onClick={() => setSession((n) => n + 1)} className={tool}>
              <RotateCw className="h-[0.75rem] w-[0.75rem]" /> {t('New')}
            </button>
            <button type="button" title={t('Clear the screen')} disabled={!open} onClick={() => (term.current?.clear(), term.current?.focus())} className={tool}>
              <Eraser className="h-[0.75rem] w-[0.75rem]" /> {t('Clear')}
            </button>
            <button type="button" aria-label={t('Full screen')} title={t('Full screen')} onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : frame.current?.requestFullscreen?.())} className={tool}>
              <Maximize className="h-[0.75rem] w-[0.75rem]" />
            </button>
          </>
        )}
        <button type="button" title={mode === 'shell' ? t('Run single commands instead (no interactive programs)') : t('Open an interactive shell')} onClick={() => (mode === 'single' && setSession((n) => n + 1), setMode(mode === 'shell' ? 'single' : 'shell'))} className={tool}>
          {mode === 'shell' ? <TextCursorInput className="h-[0.75rem] w-[0.75rem]" /> : <SquareTerminal className="h-[0.75rem] w-[0.75rem]" />}
          {mode === 'shell' ? t('One command') : t('Shell')}
        </button>
      </div>

      {mode === 'single' ? (
        canConsole ? (
          <CommandConsole className="flex-1" prompt={`${c.name}$`} run={(command) => exec.mutateAsync({ id: c.id, name: c.name, command })} placeholder={t("Runs `sh -c <command>` inside the container (30 s limit). You'll be asked for your password once.")} />
        ) : (
          <p className="text-[0.8rem] text-ink-2">{t('Container console access (docker:console) is not granted for this connected server.')}</p>
        )
      ) : (
        <>
          <div className="relative min-h-[14rem] flex-1 overflow-hidden rounded-[0.4rem] border border-line bg-[#020a14] p-[0.35rem]">
            {gate.kind === 'ready' && (!isRemote || remoteWsUrl) && (
              <XtermSession
                key={`${activeId}:${session}`}
                ref={term}
                url={
                  isRemote && remoteWsUrl
                    ? remoteWsUrl
                    : `${wsOrigin()}/api/v1/server/docker/containers/shell?${new URLSearchParams({ id: c.id, name: c.name })}`
                }
                fontSize={12}
                className="h-full w-full"
                onState={setState}
                onCtrlUsed={() => setCtrl(false)}
              />
            )}
            {overlay && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-[0.6rem] bg-[#020a14]/90 px-[1rem] text-center text-[0.78rem] text-ink-2">
                {overlay}
                {(gate.kind === 'refused' || (gate.kind === 'ready' && state.kind === 'ended')) && (
                  <button type="button" onClick={() => setSession((n) => n + 1)} className={`${tool} h-[2rem] px-[0.8rem] text-[0.76rem] text-white`}>
                    <RotateCw className="h-[0.8rem] w-[0.8rem]" /> {gate.kind === 'refused' ? t('Try again') : t('Reconnect')}
                  </button>
                )}
              </div>
            )}
          </div>
          <TerminalKeys
            className="lg:hidden"
            disabled={!open}
            ctrl={ctrl}
            onCtrl={(on) => {
              setCtrl(on);
              term.current?.armCtrl(on);
              term.current?.focus();
            }}
            send={(d) => term.current?.send(d)}
          />
        </>
      )}
    </div>
  );
}
