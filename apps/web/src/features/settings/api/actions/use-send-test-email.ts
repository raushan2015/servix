// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Email & Notifications › Mail server › Send test email: one email to me through the saved server. */
export function useSendTestEmail() {
  return useMutation({ mutationFn: () => api<{ sentTo: string }>('/settings/server/email/test', { method: 'POST' }) });
}
