// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPermissionRequestView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useCancelPermissionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<ConnectPermissionRequestView>(`/connect/permission-requests/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc),
  });
}
