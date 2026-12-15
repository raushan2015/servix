// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { CreatedApiKey } from '@servix/types';
import type { CreateApiKeyInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Create an API key (asks for the password again) — the response carries the secret, shown once. */
export function useCreateApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateApiKeyInput) => withStepUp(() => api<CreatedApiKey>('/me/api-keys', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.apiKeys });
      void qc.invalidateQueries({ queryKey: ['activity'] });
    },
  });
}
