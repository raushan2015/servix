// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MacStatus } from '@servix/types';
import type { apparmorModeSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** AppArmor profile mode. */
export function useSetApparmorProfile() {
  return useScopedMutation<z.input<typeof apparmorModeSchema>, MacStatus>(
    (serverId, input) =>
      serverAwareApi<MacStatus>(serverId, '/server/security/apparmor/profile', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
        remoteActionLabel: `Set AppArmor ${input.name} to ${input.mode}`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
