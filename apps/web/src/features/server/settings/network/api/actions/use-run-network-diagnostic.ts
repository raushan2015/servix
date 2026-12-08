'use client';

import type { netDiagSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetDiagResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateNetwork } from '../invalidate';

/** Run ping, traceroute, a DNS lookup, a port, interface or speed test from the server. */
export function useRunNetworkDiagnostic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof netDiagSchema>) => api<NetDiagResult>('/server/network/diagnose', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateNetwork(qc),
  });
}
