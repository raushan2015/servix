'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Switch the Wi-Fi radio on or off. */
export function useSetWifiRadio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { on: boolean }) => withStepUp(() => api<unknown>('/server/network/wifi/radio', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
