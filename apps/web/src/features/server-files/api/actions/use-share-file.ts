'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';
import { invalidateFiles } from '../invalidate';

/** Create a download link that expires (or has no expiry when hours is 0/null). */
export function useShareFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; hours: number | null }) => withStepUp(() => api<{ url: string; expiresAt: string | null }>('/server/files/share', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateFiles(qc),
    // The new link joins the list of links that work.
    onSettled: () => qc.invalidateQueries({ queryKey: qk.files.shares }),
  });
}
