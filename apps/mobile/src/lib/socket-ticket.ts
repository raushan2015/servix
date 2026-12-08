import type { SocketTicket } from '@servix/types';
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
