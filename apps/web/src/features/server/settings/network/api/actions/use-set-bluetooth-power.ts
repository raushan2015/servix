'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Switch the Bluetooth adapter on or off. */
export function useSetBluetoothPower() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { on: boolean }) => api<unknown>('/server/network/bluetooth/power', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
