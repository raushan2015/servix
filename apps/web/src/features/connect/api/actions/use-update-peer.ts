// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPeerView } from '@servix/types';
import type { UpdateConnectPeerInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useUpdateConnectPeer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & UpdateConnectPeerInput) =>
      api<ConnectPeerView>(`/connect/peers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateConnect(qc),
  });
}
