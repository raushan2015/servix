'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Pair with a device in pairing mode, trust it and connect. */
export function usePairBluetoothDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { address: string; label: string }) => withStepUp(() => api<unknown>('/server/network/bluetooth/pair', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
