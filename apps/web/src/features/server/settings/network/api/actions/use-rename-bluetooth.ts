'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Change the name other Bluetooth devices see. */
export function useRenameBluetooth() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string }) => api<unknown>('/server/network/bluetooth/rename', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
