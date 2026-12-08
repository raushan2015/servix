import type { TerminalSessions } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';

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

export function useTerminalSessions(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).terminal.sessions,
    queryFn: () => serverApi<TerminalSessions>(serverId, '/server/terminal/sessions'),
    enabled: Boolean(serverId),
    refetchInterval: LIVE,
  });
}

export function useTerminalSnippets(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).terminal.snippets,
    queryFn: () => serverApi<TerminalSnippet[]>(serverId, '/server/terminal/snippets'),
    enabled: Boolean(serverId),
  });
}

export function useTerminalHistory(serverId: string) {
  return useQuery({
    queryKey: qk(serverId).terminal.history,
    queryFn: () => serverApi<TerminalHistoryEntry[]>(serverId, '/server/terminal/history'),
    enabled: Boolean(serverId),
  });
}
