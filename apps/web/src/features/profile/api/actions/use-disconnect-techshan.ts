// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Sign this panel out of techshan.app and stop mobile sync for it. */
export function useDisconnectTechshan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ ok: true }>('/me/techshan-account', { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.techshanAccount }),
  });
}
