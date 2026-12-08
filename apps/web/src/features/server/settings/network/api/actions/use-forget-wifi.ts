'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Delete a saved Wi-Fi network with its password. */
export function useForgetWifi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; ssid: string }) => withStepUp(() => api<unknown>('/server/network/wifi/forget', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
