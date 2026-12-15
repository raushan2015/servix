// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SkillSettings } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSkills } from '../invalidate';

/** Install skills with or without their scripts. */
export function useSetSkillScripts() {
  return useScopedMutation<boolean, SkillSettings>(
    (serverId, allow) =>
      serverAwareApi<SkillSettings>(serverId, '/skills/scripts', {
        method: 'PUT',
        body: JSON.stringify({ allow }),
        targetResource: 'skills-scripts',
        remoteActionLabel: allow ? 'Allow skill scripts' : 'Disable skill scripts',
      }),
    (qc, serverId) => invalidateSkills(qc, serverId),
  );
}
