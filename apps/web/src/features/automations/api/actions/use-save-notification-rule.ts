'use client';

import type { AutomationNotificationChannel, AutomationNotificationRule } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateAutomations } from '../invalidate';

export interface NotificationRuleInput {
  enabled: boolean;
  onFailure: boolean;
  onTimeout: boolean;
  onSuccess: boolean;
  onRecovery: boolean;
  consecutiveFailures: number;
  cooldownMin: number;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  channels: AutomationNotificationChannel[];
}

export function useSaveNotificationRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rule }: { id: string; rule: NotificationRuleInput }) =>
      api<AutomationNotificationRule>(`/server/automations/${encodeURIComponent(id)}/notifications`, {
        method: 'PUT',
        body: JSON.stringify(rule),
      }),
    onSuccess: () => invalidateAutomations(qc),
  });
}
