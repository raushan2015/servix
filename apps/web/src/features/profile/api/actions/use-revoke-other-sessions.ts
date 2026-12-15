// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';
import { qk } from '@/lib/query-keys';

/** Sessions › Sign out all other devices. */
export function useRevokeOtherSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await authClient.revokeOtherSessions();
      if (res.error) throw new Error(res.error.message ?? 'Could not sign out other sessions');
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.sessions }),
  });
}
