// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPeerView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useRevokeConnectPeer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<ConnectPeerView>(`/connect/peers/${encodeURIComponent(id)}/revoke`, { method: 'POST', body: '{}' }),
    onSuccess: (_peer, id) => {
      qc.removeQueries({ queryKey: ['remote', id] });
      return invalidateConnect(qc);
    },
  });
}
