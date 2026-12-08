'use client';

import type { SkillSourceUpdate } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Asks the sources now, instead of going by the answer of the last ten minutes. */
export function useCheckSkillUpdates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<SkillSourceUpdate[]>('/skills/updates?fresh=true'),
    onSuccess: (state) => qc.setQueryData(qk.skillUpdates, state),
  });
}
