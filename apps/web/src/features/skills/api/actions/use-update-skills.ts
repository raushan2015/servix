// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SkillSourceUpdate } from '@servix/types';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSkills } from '../invalidate';

/** Takes the newest published skills of each given source, one after the other. */
export function useUpdateSkills() {
  const { activeId } = useActiveServer();
  const qc = useQueryClient();
  return useScopedMutation<string[], SkillSourceUpdate[]>(
    async (serverId, sources) => {
      let state: SkillSourceUpdate[] = [];
      for (const id of sources) {
        state = await serverAwareApi<SkillSourceUpdate[]>(serverId, `/skills/updates/${id}`, {
          method: 'POST',
          targetResource: id,
          remoteActionLabel: `Update skill source ${id}`,
        });
      }
      return state;
    },
    (client, serverId, state) => {
      client.setQueryData(qk.scoped(serverId, qk.skillUpdates), state);
      void invalidateSkills(client, serverId);
    },
    // Whatever went through before the failure is in use already.
    { onError: () => void invalidateSkills(qc, activeId) },
  );
}
