'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateZfs } from '../invalidate';

/** Start (or stop) a scrub: every block is read and repaired from a second copy. */
export function useScrubZfsPool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { pool: string; stop?: boolean }) => api<unknown>('/server/backup/zfs/scrub', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateZfs(qc),
  });
}
