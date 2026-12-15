// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootOrder } from '@servix/types';
import type { bootOrderSchema } from '@servix/validation';
import type { z } from 'zod';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateBoot } from '../invalidate';

/** UEFI boot order. */
export function useSetBootOrder() {
  return useScopedMutation<z.input<typeof bootOrderSchema>, BootOrder>(
    (serverId, input) =>
      serverAwareApi<BootOrder>(serverId, '/server/boot/order', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: 'boot-order',
        remoteActionLabel: 'Update UEFI boot order',
      }),
    (qc, serverId, order) => {
      qc.setQueryData(qk.scoped(serverId, qk.boot.order), order);
      return invalidateBoot(qc, serverId);
    },
  );
}
