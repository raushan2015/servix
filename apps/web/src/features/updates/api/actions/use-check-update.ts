// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { UpdateStatus } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Profile menu › Check for Updates: the server asks techshan.app now. The top bar follows the answer. */
export function useCheckUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<UpdateStatus>('/updates/check', { method: 'POST' }),
    onSuccess: (s) => qc.setQueryData(qk.update, s),
  });
}
