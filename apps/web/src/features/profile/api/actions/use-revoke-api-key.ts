// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ApiKeyItem } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Revoke — the key stops working immediately. */
export function useRevokeApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/me/api-keys/${id}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => {
      qc.setQueryData<ApiKeyItem[]>(qk.apiKeys, (prev) => prev?.filter((k) => k.id !== id));
      return Promise.all([
        qc.invalidateQueries({ queryKey: qk.apiKeys }),
        qc.invalidateQueries({ queryKey: ['activity'] }),
      ]);
    },
  });
}
