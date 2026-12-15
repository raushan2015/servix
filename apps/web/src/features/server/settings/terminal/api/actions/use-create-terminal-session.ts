// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { TERMINAL_SESSIONS } from '../queries';

/** Start a new tmux session on the server; the answer names it. */
export function useCreateTerminalSession() {
  return useScopedMutation<string | undefined, { name: string }>(
    (serverId, name) =>
      serverAwareApi<{ name: string }>(serverId, '/server/terminal/sessions', {
        method: 'POST',
        body: JSON.stringify(name ? { name } : {}),
        targetResource: name || 'tmux',
      }),
    (qc, serverId) => qc.invalidateQueries({ queryKey: qk.scoped(serverId, TERMINAL_SESSIONS) }),
  );
}
