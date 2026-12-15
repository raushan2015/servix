// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MemberWithPassword } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** A new password for a person who forgot theirs — shown once, to hand over. */
export function useResetMemberPassword() {
  return useMutation({
    mutationFn: (id: string) => withStepUp(() => api<MemberWithPassword>(`/settings/members/${id}/password`, { method: 'POST' })),
  });
}
