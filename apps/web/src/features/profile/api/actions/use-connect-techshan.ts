// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { TechshanConnectUrl } from '@servix/types';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Redirect the browser to techshan.app to approve linking this panel for mobile sync. */
export function useConnectTechshan() {
  return useMutation({
    mutationFn: (panelUrl?: string) => {
      const origin = typeof window !== 'undefined' ? window.location.origin : undefined;
      return api<TechshanConnectUrl>('/me/techshan-account/connect', {
        method: 'POST',
        body: JSON.stringify({
          panelUrl: panelUrl?.trim() || origin,
          returnOrigin: origin,
        }),
      });
    },
    onSuccess: ({ url }) => {
      if (typeof window !== 'undefined') window.location.assign(url);
    },
  });
}
