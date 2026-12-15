// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PanelAddressSettings } from '@servix/types';
import type { PanelAddressInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';
import { withStepUp } from '@/lib/step-up';

/** General Settings › Panel address › Save (asks for the password again). In force at once. */
export function useUpdatePanelAddress() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PanelAddressInput) => withStepUp(() => api<PanelAddressSettings>('/settings/server/address', { method: 'PUT', body: JSON.stringify(input) })),
    onSuccess: (s) => qc.setQueryData(qk.panelAddress, s),
  });
}
