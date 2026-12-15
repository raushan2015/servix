// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { TechshanAccountStatus } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Push the panel's current address and machine info to techshan.app now. */
export function useSyncTechshan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<TechshanAccountStatus>('/me/techshan-account/sync', { method: 'POST', body: '{}' }),
    onSuccess: (status) => {
      qc.setQueryData(qk.techshanAccount, status);
    },
  });
}
