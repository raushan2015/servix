'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Join a Wi-Fi network (saved for the next start of the server). */
export function useConnectWifi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; ssid: string; password?: string; hidden?: boolean }) => withStepUp(() => api<{ ok: true; ssid: string }>('/server/network/wifi/connect', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
