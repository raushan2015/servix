// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPeerView } from '@servix/types';
import type { AcceptConnectionRequestInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useAcceptConnectionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & AcceptConnectionRequestInput) =>
      api<ConnectPeerView>(`/connect/requests/${encodeURIComponent(id)}/accept`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateConnect(qc),
  });
}
