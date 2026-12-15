// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { TelegramChannel } from '@servix/types';
import type { ConnectTelegramInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** My notifications also go to Telegram, through a bot of my own; the bot says hello when it worked. */
export function useConnectTelegram() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ConnectTelegramInput) => api<TelegramChannel>('/me/notifications/telegram', { method: 'PUT', body: JSON.stringify(input) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.me }),
  });
}
