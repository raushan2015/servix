// Author: RAUSHAN KUMAR CHAUDHARY
import type { TerminalSessions } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useOptionalCurrentServer } from '@/features/servers/server-context';
import { LIVE, qk } from '@/lib/query-keys';
import { peerAwareServerApi, scopedServerId } from '@/lib/server-aware-api';

export interface TerminalSnippet {
  id: string;
  name: string;
  command: string;
}

export interface TerminalHistoryEntry {
  at: string;
  command: string;
  cwd: string;
}

function usePeerScope(serverId: string) {
  const ctx = useOptionalCurrentServer();
  const isThisServer = ctx?.serverId === serverId;
  const peerId = isThisServer ? ctx.activePeerId : null;
  const canAdminRead =
    !peerId || (isThisServer && Boolean(ctx.activePeer?.supportsRemoteAdmin) && ctx.hasScope('terminal:access'));
  return { peerId, scopeId: scopedServerId(serverId, peerId), canAdminRead };
}

export function useTerminalSessions(serverId: string) {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).terminal.sessions,
    queryFn: () => peerAwareServerApi<TerminalSessions>(serverId, peerId, '/server/terminal/sessions'),
    enabled: Boolean(serverId) && canAdminRead,
    refetchInterval: LIVE,
  });
}

export function useTerminalSnippets(serverId: string) {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).terminal.snippets,
    queryFn: () => peerAwareServerApi<TerminalSnippet[]>(serverId, peerId, '/server/terminal/snippets'),
    enabled: Boolean(serverId) && canAdminRead,
  });
}

export function useTerminalHistory(serverId: string) {
  const { peerId, scopeId, canAdminRead } = usePeerScope(serverId);
  return useQuery({
    queryKey: qk(scopeId).terminal.history,
    queryFn: () => peerAwareServerApi<TerminalHistoryEntry[]>(serverId, peerId, '/server/terminal/history'),
    enabled: Boolean(serverId) && canAdminRead,
  });
}
