// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authClient } from '@/lib/auth-client';
import { qk } from '@/lib/query-keys';

/** Sessions › Revoke — signs that device out. */
export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (token: string) => {
      const res = await authClient.revokeSession({ token });
      if (res.error) throw new Error(res.error.message ?? 'Could not revoke the session');
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.sessions }),
  });
}
