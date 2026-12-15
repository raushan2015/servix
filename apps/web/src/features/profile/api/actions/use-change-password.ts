// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';
import { qk } from '@/lib/query-keys';

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
  revokeOtherSessions: boolean;
}

/** Security › Change Password (Better Auth verifies the current password). */
export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ChangePasswordInput) => {
      const res = await authClient.changePassword(input);
      if (res.error) throw new Error(res.error.message ?? 'Could not change the password');
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.me });
      void qc.invalidateQueries({ queryKey: qk.sessions });
    },
  });
}
