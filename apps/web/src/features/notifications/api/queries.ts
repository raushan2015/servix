// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { NotificationFeed } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** My notifications; refreshed every 30 s so the bell's count stays current. */
export const useNotifications = () => useQuery({ queryKey: qk.notifications, queryFn: () => api<NotificationFeed>('/me/notifications?limit=20'), refetchInterval: 30_000 });
