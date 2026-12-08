'use client';

import type { SkillSourceUpdate } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { invalidateSkills } from '../invalidate';

/** Takes the newest published skills of each given source, one after the other. */
export function useUpdateSkills() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sources: string[]) => {
      let state: SkillSourceUpdate[] = [];
      for (const id of sources) state = await api<SkillSourceUpdate[]>(`/skills/updates/${id}`, { method: 'POST' });
      return state;
    },
    onSuccess: (state) => {
      qc.setQueryData(qk.skillUpdates, state);
      invalidateSkills(qc);
    },
    // Whatever went through before the failure is in use already.
    onError: () => invalidateSkills(qc),
  });
}
