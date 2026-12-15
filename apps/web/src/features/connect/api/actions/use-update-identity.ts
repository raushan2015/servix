// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectIdentityView } from '@servix/types';
import type { UpdateConnectIdentityInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateConnect } from '../invalidate';

export function useUpdateConnectIdentity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateConnectIdentityInput) =>
      api<ConnectIdentityView>('/connect/identity', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: () => invalidateConnect(qc),
  });
}
