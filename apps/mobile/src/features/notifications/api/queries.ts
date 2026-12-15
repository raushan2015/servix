// Author: RAUSHAN KUMAR CHAUDHARY
import type { NotificationFeed } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useNotifications = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).notifications,
    queryFn: () => serverApi<NotificationFeed>(serverId, '/me/notifications?limit=20'),
    enabled: Boolean(serverId),
    refetchInterval: 30_000,
  });
