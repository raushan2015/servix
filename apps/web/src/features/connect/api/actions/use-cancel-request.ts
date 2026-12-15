// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectRequestView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useCancelConnectionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<ConnectRequestView>(`/connect/requests/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: '{}' }),
    onSuccess: () => invalidateConnect(qc),
  });
}
