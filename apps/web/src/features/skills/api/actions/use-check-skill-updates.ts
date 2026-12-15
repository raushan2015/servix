// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SkillSourceUpdate } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Asks the sources now, instead of going by the answer of the last ten minutes. */
export function useCheckSkillUpdates() {
  return useScopedMutation<void, SkillSourceUpdate[]>(
    (serverId) => serverAwareApi<SkillSourceUpdate[]>(serverId, '/skills/updates?fresh=true'),
    (qc, serverId, state) => {
      qc.setQueryData(qk.scoped(serverId, qk.skillUpdates), state);
    },
  );
}
