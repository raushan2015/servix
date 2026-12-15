// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import type { PreferencesInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Preferences + Notifications toggles; optimistic so switches flip instantly. */
export function useUpdatePreferences() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PreferencesInput) => api<Me>('/me/preferences', { method: 'PATCH', body: JSON.stringify(input) }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: qk.me });
      const prev = qc.getQueryData<Me>(qk.me);
      if (prev) qc.setQueryData<Me>(qk.me, { ...prev, user: { ...prev.user, preferences: { ...prev.user.preferences, ...input } } });
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(qk.me, ctx.prev),
    onSuccess: (me) => qc.setQueryData(qk.me, me),
  });
}
