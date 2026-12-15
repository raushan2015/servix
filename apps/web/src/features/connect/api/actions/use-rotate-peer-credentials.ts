// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPeerView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useRotatePeerCredentials() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<ConnectPeerView>(`/connect/peers/${encodeURIComponent(id)}/rotate-credentials`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc),
  });
}
