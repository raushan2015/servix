// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FileContent } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateFiles } from '../invalidate';

/** Save text (keeps the previous content as a version). */
export function useWriteFile() {
  return useScopedMutation<{ path: string; content: string; expectedModifiedAt?: string }, FileContent>(
    (serverId, input) =>
      serverAwareApi<FileContent>(serverId, '/server/files/write', {
        method: 'POST',
        body: JSON.stringify(input),
        requiresStepUp: true,
        targetResource: input.path,
        remoteActionLabel: `Save file ${input.path}`,
      }),
    (qc, serverId) => invalidateFiles(qc, serverId),
  );
}
