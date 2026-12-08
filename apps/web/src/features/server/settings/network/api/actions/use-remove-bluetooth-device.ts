'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Forget a device: its pairing is deleted. */
export function useRemoveBluetoothDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { address: string; label: string }) => withStepUp(() => api<unknown>('/server/network/bluetooth/remove', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
