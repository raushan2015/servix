// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { UpdateInstall } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Software Update › Update now: the server installs the newest version itself. Asks for the password first. */
export function useStartUpdateInstall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => withStepUp(() => api<UpdateInstall>('/updates/install', { method: 'POST', body: '{}' })),
    onSuccess: (s) => qc.setQueryData(qk.updateInstall, s),
  });
}
