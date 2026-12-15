// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { DeployStackInput } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateDocker } from '../invalidate';

/** Deploy a stack from a template, Git or pasted compose. */
export function useDeployStack() {
  return useScopedMutation<DeployStackInput, { output: string; notes: string[] }>(
    (serverId, input) =>
      serverAwareApi<{ output: string; notes: string[] }>(serverId, '/server/docker/stacks', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.name,
      }),
    (qc, serverId) => invalidateDocker(qc, serverId),
  );
}
