'use client';

import type { UpsActionResult, UpsQuickActionPayload } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { withStepUp } from '@/lib/step-up';
import { api } from '@/lib/api';

export function useRunUpsAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpsQuickActionPayload) =>
      withStepUp(() =>
        api<UpsActionResult>('/server/ups/action', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'ups'] });
    },
  });
}
