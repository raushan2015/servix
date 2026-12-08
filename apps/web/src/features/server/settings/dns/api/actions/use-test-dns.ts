'use client';

import type { DnsTestResult } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Resolve a name on the host and time the answer — a real resolution test. */
export function useTestDns() {
  return useMutation({
    mutationFn: (name: string) => api<DnsTestResult>('/server/dns/test', { method: 'POST', body: JSON.stringify({ name }) }),
  });
}
