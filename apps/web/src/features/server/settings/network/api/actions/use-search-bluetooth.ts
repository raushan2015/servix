'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Look for Bluetooth devices nearby for a few seconds. */
export function useSearchBluetooth() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { seconds?: number }) => api<{ seconds: number }>('/server/network/bluetooth/search', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
