// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationNotificationChannel, AutomationNotificationRule } from '@servix/types';
import type { automationNotificationRuleSchema } from '@servix/validation';
import type { z } from 'zod';
import { currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';

/** PUT /server/automations/:id/notifications — configure per-automation notification rules. */
@Injectable()
export class SaveNotificationRuleCommand {
  constructor(@Inject(TENANT_DB) private readonly db: TenantDb) {}

  async execute(
    automationId: string,
    input: z.infer<typeof automationNotificationRuleSchema>,
  ): Promise<AutomationNotificationRule> {
    const existing = await this.db.automationNotificationRule.findFirst({ where: { automationId } });
    const data = {
      enabled: input.enabled,
      onFailure: input.onFailure,
      onTimeout: input.onTimeout,
      onSuccess: input.onSuccess,
      onRecovery: input.onRecovery,
      consecutiveFailures: input.consecutiveFailures,
      cooldownMin: input.cooldownMin,
      quietHoursStart: input.quietHoursStart,
      quietHoursEnd: input.quietHoursEnd,
      channels: input.channels,
    };

    const row = existing
      ? await this.db.automationNotificationRule.update({ where: { id: existing.id }, data })
      : await this.db.automationNotificationRule.create({
          data: {
            organizationId: currentOrgId(),
            automationId,
            ...data,
          },
        });

    return {
      automationId: row.automationId,
      enabled: row.enabled,
      onFailure: row.onFailure,
      onTimeout: row.onTimeout,
      onSuccess: row.onSuccess,
      onRecovery: row.onRecovery,
      consecutiveFailures: row.consecutiveFailures,
      cooldownMin: row.cooldownMin,
      quietHoursStart: row.quietHoursStart,
      quietHoursEnd: row.quietHoursEnd,
      channels: row.channels as AutomationNotificationChannel[],
    };
  }
}
