// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SudoSettings } from '@servix/types';
import type { sudoSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateAccounts } from '../invalidate';

/** Sudo password prompt, timeout and log file. */
export function useSetSudoSettings() {
  return useScopedMutation<z.input<typeof sudoSettingsSchema>, SudoSettings>(
    (serverId, input) =>
      serverAwareApi<SudoSettings>(serverId, '/server/accounts/sudo', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'sudoers',
        remoteActionLabel: 'Update sudo settings',
      }),
    (qc, serverId) => invalidateAccounts(qc, serverId),
  );
}
