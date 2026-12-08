'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Connect a paired device. */
export function useConnectBluetoothDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { address: string; label: string }) => api<unknown>('/server/network/bluetooth/connect', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
