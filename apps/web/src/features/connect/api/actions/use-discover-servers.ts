// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectDiscoveryResult } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useDiscoverServers() {
  return useMutation({
    mutationFn: () => api<ConnectDiscoveryResult>('/connect/discover', { method: 'POST', body: '{}' }),
  });
}
