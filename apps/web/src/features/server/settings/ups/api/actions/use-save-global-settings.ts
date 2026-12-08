'use client';

import type { UpsGlobalSettings } from '@servix/types';
import type { upsGlobalSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

export function useSaveGlobalSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof upsGlobalSettingsSchema>) =>
      withStepUp(() =>
        api<UpsGlobalSettings>('/server/ups/global', {
          method: 'POST',
          body: JSON.stringify(input),
        }),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['server', 'ups'] });
    },
  });
}
