// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectPairingCodeView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useCreatePairingCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<ConnectPairingCodeView>('/connect/pairing-code', { method: 'POST', body: '{}' }),
    onSuccess: () => invalidateConnect(qc),
  });
}
