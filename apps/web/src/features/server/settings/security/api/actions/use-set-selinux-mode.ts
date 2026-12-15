// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MacStatus } from '@servix/types';
import type { selinuxModeSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSecurity } from '../invalidate';

/** SELinux enforcing or permissive. */
export function useSetSelinuxMode() {
  return useScopedMutation<z.input<typeof selinuxModeSchema>, MacStatus>(
    (serverId, input) =>
      serverAwareApi<MacStatus>(serverId, '/server/security/selinux', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'selinux',
        remoteActionLabel: `Set SELinux mode to ${input.mode}`,
      }),
    (qc, serverId) => invalidateSecurity(qc, serverId),
  );
}
