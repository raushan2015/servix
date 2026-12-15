// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { GeneralSettings } from '@servix/types';
import type { GeneralSettingsInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** General Settings › Save. The timezone changes every "today"/"this month", so all data is refetched. */
export function useUpdateGeneral() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GeneralSettingsInput) => api<GeneralSettings>('/settings/general', { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: (s) => {
      qc.setQueryData(qk.generalSettings, s);
      void qc.invalidateQueries();
    },
  });
}
