// Author: RAUSHAN KUMAR CHAUDHARY
import { useEffect, useRef, useState } from 'react';
import { t } from '@/lib/i18n';
import { buildPeerStreamSocketUrl, buildTicketedSocketUrl } from '@/lib/socket-ticket';

/** The host agent accepts JSON input and returns binary PTY output plus JSON control frames. */
export function useTmuxSession(
  serverId: string,
  peerId: string | null,
  session: string | null,
  appendOutput: (text: string) => void,
) {
  const socket = useRef<WebSocket | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<{
    session: string;
    attempt: number;
    state: 'connected' | 'disconnected';
  }>();
  const state = status?.session === session && status.attempt === attempt ? status.state : 'connecting';

  useEffect(() => {
    if (!session) return;
    let disposed = false;
    let ws: WebSocket | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const connect = async () => {
      const url = peerId
        ? await buildPeerStreamSocketUrl(serverId, peerId, 'terminal', { mode: 'tmux', session }, { cols: '120', rows: '34' })
        : await buildTicketedSocketUrl(serverId, `/ai-agents/terminal?mode=tmux&session=${encodeURIComponent(session)}&cols=120&rows=34`);
      if (disposed) return;
      const decoder = new TextDecoder();
      const client = new WebSocket(url);
      ws = client;
      client.binaryType = 'arraybuffer';
      timeout = setTimeout(() => {
        if (client.readyState === WebSocket.CONNECTING) client.close();
      }, 10_000);
      client.onopen = () => {
        if (disposed) return;
        clearTimeout(timeout);
        socket.current = client;
        setStatus({ session, attempt, state: 'connected' });
      };
      client.onmessage = ({ data }) => {
        if (disposed) return;
        if (typeof data !== 'string') {
          appendOutput(decoder.decode(new Uint8Array(data), { stream: true }));
          return;
        }
        try {
          const frame = JSON.parse(data) as { t: string; code?: number; message?: string };
          if (frame.t === 'error') appendOutput(frame.message ?? t('The terminal failed.'));
          if (frame.t === 'exit') appendOutput(frame.code === 0 ? t('Finished.') : t('Ended (exit code {v1}).', { v1: frame.code ?? '?' }));
        } catch {
          appendOutput(data);
        }
      };
      client.onerror = client.onclose = () => {
        if (disposed) return;
        clearTimeout(timeout);
        socket.current = null;
        setStatus({ session, attempt, state: 'disconnected' });
      };
    };
    void connect().catch((err) => {
      if (disposed) return;
      setStatus({ session, attempt, state: 'disconnected' });
      appendOutput(err instanceof Error ? err.message : t('The terminal failed.'));
    });
    return () => {
      disposed = true;
      clearTimeout(timeout);
      socket.current = null;
      ws?.close();
    };
  }, [serverId, peerId, session, attempt, appendOutput]);

  const send = (data: string) => {
    const client = socket.current;
    if (state !== 'connected' || !client || client.readyState !== WebSocket.OPEN) return false;
    client.send(JSON.stringify({ t: 'in', d: data }));
    return true;
  };

  return { state, send, reconnect: () => setAttempt((n) => n + 1) };
}
