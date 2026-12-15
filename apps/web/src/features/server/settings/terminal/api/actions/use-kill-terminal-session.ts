// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { TERMINAL_SESSIONS } from '../queries';

/** Close one tmux session on the server. */
export function useKillTerminalSession() {
  return useScopedMutation<string, unknown>(
    (serverId, name) =>
      serverAwareApi(serverId, '/server/terminal/sessions/kill', {
        method: 'POST',
        body: JSON.stringify({ name }),
        targetResource: name,
      }),
    (qc, serverId) => qc.invalidateQueries({ queryKey: qk.scoped(serverId, TERMINAL_SESSIONS) }),
  );
}
