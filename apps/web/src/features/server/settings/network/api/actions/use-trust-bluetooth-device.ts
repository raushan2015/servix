'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Whether a paired device may connect without being asked. */
export function useTrustBluetoothDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { address: string; label: string; on: boolean }) => withStepUp(() => api<unknown>('/server/network/bluetooth/trust', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
