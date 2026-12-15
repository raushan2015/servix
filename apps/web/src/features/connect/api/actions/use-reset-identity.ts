// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectIdentityView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useResetConnectIdentity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<ConnectIdentityView>('/connect/identity/reset', { method: 'POST', body: '{}' }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ['remote'] });
      return invalidateConnect(qc);
    },
  });
}
