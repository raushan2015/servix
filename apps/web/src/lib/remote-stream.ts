// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectRemoteStreamTicketView } from '@servix/types';
import { api } from './api';
import { withStepUp } from './step-up';
import { wsOrigin } from './ws-origin';

/**
 * Requests a single-use encrypted stream ticket from Servix Connect (`POST /connect/peers/:id/stream-ticket`)
 * and builds the local origin WebSocket relay URL (`/api/v1/connect/peers/:id/ws?streamTicket=...`).
 */
export async function openRemoteStreamUrl(
  peerId: string,
  streamType: 'terminal' | 'container_shell' | 'vm_console',
  params: Record<string, string>,
  requireStepUp = false,
): Promise<string> {
  const call = () =>
    api<ConnectRemoteStreamTicketView>(`/connect/peers/${encodeURIComponent(peerId)}/stream-ticket`, {
      method: 'POST',
      body: JSON.stringify({ streamType, params }),
    });
  const issued = requireStepUp ? await withStepUp(call) : await call();
  return `${wsOrigin()}/api/v1/connect/peers/${encodeURIComponent(peerId)}/ws?${new URLSearchParams({
    streamTicket: issued.ticket,
  })}`;
}
