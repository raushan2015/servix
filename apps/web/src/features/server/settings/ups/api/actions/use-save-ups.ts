'use client';

import type { UpsDeviceConfig } from '@servix/types';
import type { upsSaveDeviceSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

export function useSaveUps() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof upsSaveDeviceSchema>) =>
      withStepUp(() =>
        api<UpsDeviceConfig>('/server/ups/save', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'ups'] });
    },
  });
}
