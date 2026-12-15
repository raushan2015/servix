// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootOrder } from '@servix/types';
import type { bootEntryActionSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** Enable, disable or boot-once a UEFI entry. */
export function useBootEntryAction() {
  return useScopedMutation<z.input<typeof bootEntryActionSchema>, BootOrder>(
    (serverId, input) =>
      serverAwareApi<BootOrder>(serverId, '/server/boot/order/entry', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.num ?? 'boot-order',
        remoteActionLabel: `Boot entry ${input.action}`,
      }),
    (qc, serverId) => invalidateBoot(qc, serverId),
  );
}
