// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServerEmailSettings } from '@servix/types';
import type { ServerEmailInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** Email & Notifications › Mail server › Save (asks for the password again). */
export function useUpdateServerEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ServerEmailInput) => withStepUp(() => api<ServerEmailSettings>('/settings/server/email', { method: 'PUT', body: JSON.stringify(input) })),
    onSuccess: (s) => {
      qc.setQueryData(qk.serverEmail, s);
      // Profile › Notifications says whether emails can be sent at all.
      void qc.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
