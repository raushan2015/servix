// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SkillSettings } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateSkills } from '../invalidate';

/** The skills on the server: every AI agent there finds them. */
export function useSetInstalledSkills() {
  return useScopedMutation<string[], SkillSettings>(
    (serverId, skills) =>
      serverAwareApi<SkillSettings>(serverId, '/skills/installed', {
        method: 'PUT',
        body: JSON.stringify({ skills }),
        targetResource: 'skills',
        remoteActionLabel: 'Update installed skills',
      }),
    (qc, serverId) => invalidateSkills(qc, serverId),
  );
}
