'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Whether a saved Wi-Fi network is joined by itself when in range. */
export function useSetWifiAutoconnect() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { uuid: string; ssid: string; autoconnect: boolean }) => api<unknown>('/server/network/wifi/autoconnect', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
