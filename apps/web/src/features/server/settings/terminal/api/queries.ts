// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { TerminalSessions } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';

export const TERMINAL_SESSIONS = ['server', 'terminal', 'sessions'] as const;

/** The server's own shell and its tmux sessions; asked again every ten seconds. */
export const useTerminalSessions = () => {
  const { activeId, isRemote, activeServer, hasScope } = useActiveServer();
  const canRead = !isRemote || (activeServer.supportsRemoteAdmin && hasScope('terminal:access'));
  return useQuery({
    queryKey: qk.scoped(activeId, TERMINAL_SESSIONS),
    queryFn: () => serverAwareApi<TerminalSessions>(activeId, '/server/terminal/sessions'),
    enabled: canRead,
    refetchInterval: 10_000,
  });
};
