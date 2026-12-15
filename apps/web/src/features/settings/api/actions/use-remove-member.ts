// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Remove a person: their account is gone and they are signed out. */
export function useRemoveMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => withStepUp(() => api<void>(`/settings/members/${id}`, { method: 'DELETE' })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.members }),
  });
}
