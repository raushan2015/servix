// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type RFB from '@novnc/novnc';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { openRemoteStreamUrl } from '@/lib/remote-stream';
import { wsOrigin } from '@/lib/ws-origin';
import { t } from '@/lib/i18n';

export interface VmLiveConsoleHandle {
  ctrlAltDel(): void;
  paste(text: string): void;
  focus(): void;
}

type State = { kind: 'connecting' } | { kind: 'open' } | { kind: 'closed'; reason: string } | { kind: 'password' };

/**
 * The VM's screen with keyboard and mouse, in the page (noVNC over the API's
 * console WebSocket, or encrypted Servix Connect stream when remote). The picture
 * is scaled to the box; click it to type.
 */
export function VmLiveConsole({
  name,
  serverId = 'local',
  className,
  ref,
}: {
  name: string;
  serverId?: string;
  className?: string;
  ref?: Ref<VmLiveConsoleHandle>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const rfb = useRef<RFB | null>(null);
  const [state, setState] = useState<State>({ kind: 'connecting' });
  const [attempt, setAttempt] = useState(0);
  const [password, setPassword] = useState('');

  useImperativeHandle(ref, () => ({
    ctrlAltDel: () => rfb.current?.sendCtrlAltDel(),
    paste: (text) => rfb.current?.clipboardPasteFrom(text),
    focus: () => rfb.current?.focus(),
  }));

  useEffect(() => {
    let disposed = false;
    void (async () => {
      try {
        const [{ default: Rfb }, url] = await Promise.all([
          import('@novnc/novnc'),
          serverId !== 'local'
            ? openRemoteStreamUrl(serverId, 'vm_console', { name })
            : Promise.resolve(`${wsOrigin()}/api/v1/server/vms/console?${new URLSearchParams({ name })}`),
        ]);
        if (disposed || !host.current) return;
        // Opened here rather than by noVNC so the server's reason for closing ("Start it first") can be shown.
        const ws = new WebSocket(url);
        ws.binaryType = 'arraybuffer';
        let reason = '';
        ws.addEventListener('close', (e) => {
          reason = e.reason || (e.code === 1006 ? 'The console could not be reached. Sign in again as the server owner, or check that the VM is running.' : '');
        });
        const r = new Rfb(host.current, ws);
        r.scaleViewport = true;
        r.focusOnClick = true;
        r.background = '#050b14';
        r.addEventListener('connect', () => !disposed && (setState({ kind: 'open' }), r.focus()));
        r.addEventListener('disconnect', () => !disposed && setState({ kind: 'closed', reason: reason || 'The console was disconnected.' }));
        r.addEventListener('credentialsrequired', () => !disposed && setState({ kind: 'password' }));
        r.addEventListener('securityfailure', () => {
          reason = 'The VM display refused the password.';
        });
        rfb.current = r;
      } catch (e) {
        if (!disposed) {
          setState({
            kind: 'closed',
            reason: e instanceof Error ? e.message : t('Could not connect to the remote VM console.'),
          });
        }
      }
    })();
    return () => {
      disposed = true;
      try {
        rfb.current?.disconnect();
      } catch {
        /* already closed */
      }
      rfb.current = null;
    };
  }, [name, serverId, attempt]);

  return (
    <div className={`relative overflow-hidden rounded-[0.35rem] border border-line-strong bg-[#050b14] ${className ?? ''}`}>
      <div ref={host} className="absolute inset-0" aria-label={t('Console of {name}', { name })} />
      {state.kind === 'connecting' && <p className="absolute inset-0 flex items-center justify-center text-[0.76rem] text-ink-2">{t('Connecting to {name}…', { name })}</p>}
      {state.kind === 'closed' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[0.6rem] bg-[#050b14]/90 px-[1rem] text-center">
          <p className="text-[0.76rem] text-ink">{state.reason}</p>
          <button type="button" onClick={() => (setState({ kind: 'connecting' }), setAttempt((n) => n + 1))} className="rounded-[0.4rem] border border-line-strong px-[0.8rem] py-[0.35rem] text-[0.76rem] text-white hover:border-brand/60">
            {t('Reconnect')}
          </button>
        </div>
      )}
      {state.kind === 'password' && (
        <form
          className="absolute inset-0 flex flex-col items-center justify-center gap-[0.6rem] bg-[#050b14]/90 px-[1rem]"
          onSubmit={(e) => {
            e.preventDefault();
            rfb.current?.sendCredentials({ password });
            setPassword('');
            setState({ kind: 'connecting' });
          }}
        >
          <label className="text-[0.76rem] text-ink" htmlFor={`vnc-password-${name}`}>
            {t("This VM's display asks for its VNC password")}
          </label>
          <input id={`vnc-password-${name}`} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-[14rem] max-lg:max-w-full rounded-[0.4rem] border border-line-strong bg-[#020b18] px-[0.6rem] py-[0.35rem] text-[0.78rem] text-white outline-none focus:border-brand" />
          <button type="submit" className="rounded-[0.4rem] border border-line-strong px-[0.8rem] py-[0.35rem] text-[0.76rem] text-white hover:border-brand/60">
            {t('Connect')}
          </button>
        </form>
      )}
    </div>
  );
}
