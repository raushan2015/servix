// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Quick Actions › Clear Cache. */
export function useClearCache() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ cleared: true }>('/settings/cache/clear', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries(),
  });
}
