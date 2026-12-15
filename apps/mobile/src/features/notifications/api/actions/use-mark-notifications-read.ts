// Author: RAUSHAN KUMAR CHAUDHARY
import type { NotificationFeed } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export function useMarkNotificationsRead(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) =>
      serverApi<{ updated: number }>(serverId, '/me/notifications/read', {
        method: 'POST',
        body: JSON.stringify(ids ? { ids } : {}),
      }),
    onMutate: (ids) => {
      qc.setQueryData<NotificationFeed>(qk(serverId).notifications, (f) => {
        if (!f) return f;
        const items = f.items.map((n) =>
          !ids || ids.includes(n.id) ? { ...n, read: true } : n,
        );
        const unread = ids
          ? Math.max(0, f.unread - f.items.filter((n) => !n.read && ids.includes(n.id)).length)
          : 0;
        return { ...f, items, unread };
      });
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: qk(serverId).notifications }),
  });
}
