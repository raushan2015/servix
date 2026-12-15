// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MemberWithPassword } from '@servix/types';
import type { AddMemberInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Add a person to the server (asks for the password again) — the answer carries their first password, shown once. */
export function useAddMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddMemberInput) => withStepUp(() => api<MemberWithPassword>('/settings/members', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.members }),
  });
}
