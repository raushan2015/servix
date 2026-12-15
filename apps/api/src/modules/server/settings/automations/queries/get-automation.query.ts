// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type {
  AutomationDetail,
  AutomationNotificationChannel,
  AutomationNotificationRule,
  AutomationPolicy,
  AutomationSummary,
  AutomationVersion,
} from '@servix/types';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { notFound } from '../../../../../core/errors/problem.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { AutomationAccess, draftOnlySummary, draftToPayload } from '../shared/automation-access.js';

interface HostDetailResponse {
  summary: AutomationSummary;
  publishedSource: string | null;
  publishedPolicy: AutomationPolicy;
  versions: AutomationVersion[];
}

/** GET /server/automations/:id — read automation effective state, draft, versions and notification rule. */
@Injectable()
export class GetAutomationQuery {
  constructor(
    private readonly agent: HostAgentClient,
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly access: AutomationAccess,
  ) {}

  async run(automationId: string): Promise<AutomationDetail> {
    const includeSource = this.access.canReadSourceAndLogs();
    const [draft, rule] = await Promise.all([
      this.db.automationDraft.findFirst({ where: { automationId } }),
      this.db.automationNotificationRule.findFirst({ where: { automationId } }),
    ]);

    let hostDetail: HostDetailResponse | null = null;
    try {
      hostDetail = await this.agent.get<HostDetailResponse>(
        `/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=${includeSource ? 'true' : 'false'}`,
      );
    } catch (e) {
      if (!draft) throw e;
    }

    if (!hostDetail && !draft) throw notFound('Automation');

    const notificationRule: AutomationNotificationRule | null = rule
      ? {
          automationId: rule.automationId,
          enabled: rule.enabled,
          onFailure: rule.onFailure,
          onTimeout: rule.onTimeout,
          onSuccess: rule.onSuccess,
          onRecovery: rule.onRecovery,
          consecutiveFailures: rule.consecutiveFailures,
          cooldownMin: rule.cooldownMin,
          quietHoursStart: rule.quietHoursStart,
          quietHoursEnd: rule.quietHoursEnd,
          channels: rule.channels as AutomationNotificationChannel[],
        }
      : null;

    if (!hostDetail && draft) {
      const summary = draftOnlySummary(draft);
      return {
        ...summary,
        publishedSource: null,
        publishedPolicy: null,
        draft: includeSource
          ? {
              ...draftToPayload(draft),
              updatedAt: draft.updatedAt.toISOString(),
              updatedBy: draft.updatedById,
            }
          : null,
        latestVersions: [],
        notificationRule,
      };
    }

    const detail = hostDetail!;
    return {
      ...detail.summary,
      hasDraftChanges: Boolean(draft),
      publishedSource: includeSource ? detail.publishedSource : null,
      publishedPolicy: detail.publishedPolicy,
      draft:
        draft && includeSource
          ? {
              ...draftToPayload(draft),
              updatedAt: draft.updatedAt.toISOString(),
              updatedBy: draft.updatedById,
            }
          : null,
      latestVersions: detail.versions,
      notificationRule,
    };
  }
}
