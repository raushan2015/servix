// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPeerView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useReconnectConnectPeer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<ConnectPeerView>(`/connect/peers/${encodeURIComponent(id)}/reconnect`, { method: 'POST', body: '{}' }),
    onSuccess: () => invalidateConnect(qc),
  });
}
