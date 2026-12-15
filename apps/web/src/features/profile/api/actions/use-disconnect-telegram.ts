// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Stop sending my notifications to Telegram and forget the bot. */
export function useDisconnectTelegram() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>('/me/notifications/telegram', { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}
