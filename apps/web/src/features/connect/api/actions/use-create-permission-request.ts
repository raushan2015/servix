// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPermissionRequestView } from '@servix/types';
import type { CreatePermissionRequestInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useCreatePermissionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ peerId, ...body }: { peerId: string } & CreatePermissionRequestInput) =>
      api<ConnectPermissionRequestView>(`/connect/peers/${encodeURIComponent(peerId)}/permission-requests`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateConnect(qc),
  });
}
