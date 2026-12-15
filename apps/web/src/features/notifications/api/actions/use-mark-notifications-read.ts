// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NotificationFeed } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Mark some (or all) of my notifications read — optimistic, so the badge drops at once. */
export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => api<{ updated: number }>('/me/notifications/read', { method: 'POST', body: JSON.stringify(ids ? { ids } : {}) }),
    onMutate: (ids) => {
      qc.setQueryData<NotificationFeed>(qk.notifications, (f) => {
        if (!f) return f;
        const items = f.items.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n));
        return { ...f, items, unread: ids ? Math.max(0, f.unread - f.items.filter((n) => !n.read && ids.includes(n.id)).length) : 0 };
      });
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.notifications }),
  });
}
