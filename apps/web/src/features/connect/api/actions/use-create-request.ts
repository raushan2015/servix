// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectRequestView } from '@servix/types';
import type { CreateConnectionRequestInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useCreateConnectionRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateConnectionRequestInput) =>
      api<ConnectRequestView>('/connect/requests', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: () => invalidateConnect(qc),
  });
}
