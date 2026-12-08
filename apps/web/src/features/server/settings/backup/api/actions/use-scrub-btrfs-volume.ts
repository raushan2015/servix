'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateBtrfs } from '../invalidate';

/** Start (or stop) a scrub of a volume. */
export function useScrubBtrfsVolume() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; name: string; stop?: boolean }) => api<unknown>('/server/backup/btrfs/scrub', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateBtrfs(qc),
  });
}
