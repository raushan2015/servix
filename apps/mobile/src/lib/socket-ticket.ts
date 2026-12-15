// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectRemoteStreamTicketView, SocketTicket } from '@servix/types';
import { serverApi } from './api';
import { getServerById } from './servers';

/**
 * Requests a one-time 30-second WebSocket ticket (`POST /api/v1/me/socket-ticket`)
 * and builds the full `ws://` or `wss://` URL with `?ticket=<ticket>` (MOBILE-SYSTEM-DESIGN §4, §9).
 */
export async function requestSocketTicket(serverId: string): Promise<SocketTicket> {
  return serverApi<SocketTicket>(serverId, '/me/socket-ticket', { method: 'POST' });
}

export async function buildTicketedSocketUrl(serverId: string, pathAndQuery: string): Promise<string> {
  const server = getServerById(serverId);
  if (!server) {
    throw new Error('Server not found');
  }
  const { ticket } = await requestSocketTicket(serverId);
  const wsBase = server.address.replace(/\/+$/, '').replace(/^http/, 'ws');
  const normalizedPath = pathAndQuery.startsWith('/api/')
    ? pathAndQuery
    : `/api/v1${pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`}`;
  const sep = normalizedPath.includes('?') ? '&' : '?';
  return `${wsBase}${normalizedPath}${sep}ticket=${encodeURIComponent(ticket)}`;
}

/**
 * Issues BOTH a local Mobile WebSocket ticket AND a single-use Servix Connect stream ticket,
 * returning the WebSocket URL pointing to `/api/v1/connect/peers/:peerId/ws`.
 */
export async function buildPeerStreamSocketUrl(
  serverId: string,
  peerId: string,
  streamType: 'terminal' | 'container_shell' | 'vm_console',
  params: Record<string, string>,
  extraQuery?: Record<string, string>,
): Promise<string> {
  const server = getServerById(serverId);
  if (!server) {
    throw new Error('Server not found');
  }
  const [authTicket, streamTicket] = await Promise.all([
    requestSocketTicket(serverId),
    serverApi<ConnectRemoteStreamTicketView>(
      serverId,
      `/connect/peers/${encodeURIComponent(peerId)}/stream-ticket`,
      {
        method: 'POST',
        body: JSON.stringify({ streamType, params }),
      },
    ),
  ]);
  const wsBase = server.address.replace(/\/+$/, '').replace(/^http/, 'ws');
  const q = new URLSearchParams({
    ticket: authTicket.ticket,
    streamTicket: streamTicket.ticket,
    ...(extraQuery ?? {}),
  });
  return `${wsBase}/api/v1/connect/peers/${encodeURIComponent(peerId)}/ws?${q}`;
}
