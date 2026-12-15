// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import type { UpdateProfileInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { setActiveLanguage } from '@/lib/i18n';
import { storeMe } from '../invalidate';

/** Update the signed-in user's profile (name, language). */
export function useUpdateProfile(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) =>
      serverApi<Me>(serverId, '/me', {
        method: 'PATCH',
        body: JSON.stringify(input),
      }),
    onSuccess: (me) => {
      storeMe(qc, serverId, me);
      const lang = me.user.language ?? me.organization.language;
      if (lang) setActiveLanguage(lang);
    },
  });
}
