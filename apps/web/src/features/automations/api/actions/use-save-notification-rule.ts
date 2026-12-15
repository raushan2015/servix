// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationNotificationChannel, AutomationNotificationRule } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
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
  return useScopedMutation<{ id: string; rule: NotificationRuleInput }, AutomationNotificationRule>(
    (serverId, { id, rule }) =>
      serverAwareApi<AutomationNotificationRule>(serverId, `/server/automations/${encodeURIComponent(id)}/notifications`, {
        method: 'PUT',
        body: JSON.stringify(rule),
        targetResource: id,
        remoteActionLabel: `Save notification rule for automation ${id}`,
      }),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
