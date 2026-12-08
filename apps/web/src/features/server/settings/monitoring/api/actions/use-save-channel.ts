'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { NotificationChannel } from '@servix/types';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Create or update a notification channel (persisted on the host). */
export function useSaveChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (channel: NotificationChannel) => api('/server/monitoring/channels', { method: 'POST', body: JSON.stringify({ channel }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk.monitoring.overview }),
  });
}
