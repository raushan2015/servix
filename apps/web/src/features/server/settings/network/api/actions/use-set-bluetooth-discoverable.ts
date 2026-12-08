'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Let other devices find and pair with the server, or stop that. */
export function useSetBluetoothDiscoverable() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { on: boolean }) => withStepUp(() => api<unknown>('/server/network/bluetooth/discoverable', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
