// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MemberRow } from '@servix/types';
import type { UpdateMemberInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Another role, or other parts of My Server, for a person. */
export function useUpdateMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateMemberInput & { id: string }) => withStepUp(() => api<MemberRow>(`/settings/members/${id}`, { method: 'PATCH', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.members }),
  });
}
