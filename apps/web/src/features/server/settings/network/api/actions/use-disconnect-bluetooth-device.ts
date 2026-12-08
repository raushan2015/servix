'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Disconnect a device (it stays paired). */
export function useDisconnectBluetoothDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { address: string; label: string }) => api<unknown>('/server/network/bluetooth/disconnect', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
