// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { promptSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Show or hide the hostname in shell prompts. */
export function useSetPrompt() {
  return useScopedMutation<z.input<typeof promptSchema>, { ok: true }>(
    (serverId, input) =>
      serverAwareApi<{ ok: true }>(serverId, '/server/system/prompt', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'shell-prompt',
        remoteActionLabel: `${input.show ? 'Show' : 'Hide'} hostname in shell prompt`,
      }),
    (qc, serverId) => invalidateServerSettings(qc, serverId),
  );
}
