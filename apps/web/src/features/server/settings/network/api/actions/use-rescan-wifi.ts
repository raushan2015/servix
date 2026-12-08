'use client';

import type { WifiOverview } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Ask the adapter to listen again (a few seconds) and show what it hears now. */
export function useRescanWifi() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string }) => api<WifiOverview>(`/server/network/wifi?name=${encodeURIComponent(input.name)}&rescan=1`),
    onSuccess: (data, input) => qc.setQueryData(qk.network.wifi(input.name), data),
  });
}
