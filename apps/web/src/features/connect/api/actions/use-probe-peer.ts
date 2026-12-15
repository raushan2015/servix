// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectProbeResult } from '@servix/types';
import type { ProbePeerInput } from '@servix/validation';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useProbePeer() {
  return useMutation({
    mutationFn: (body: ProbePeerInput) =>
      api<ConnectProbeResult>('/connect/probe', { method: 'POST', body: JSON.stringify(body) }),
  });
}
