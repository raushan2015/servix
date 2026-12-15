// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { AutomationPolicy, AutomationPreflightResult, AutomationSummary, AutomationTrigger } from '@servix/types';
import type { preflightAutomationSchema } from '@servix/validation';
import type { z } from 'zod';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { notFound } from '../../../../../core/errors/problem.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';

/** POST /server/automations/:id/preflight — run non-executing syntax, interpreter, path and schedule checks. */
@Injectable()
export class PreflightAutomationCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
  ) {}

  async execute(automationId: string, input: z.infer<typeof preflightAutomationSchema>): Promise<AutomationPreflightResult> {
    const draft = await this.db.automationDraft.findFirst({ where: { automationId } });
    let language = input.language ?? (draft?.language as AutomationSummary['language'] | undefined);
    let source = input.source ?? draft?.source;
    let trigger = input.trigger ?? (draft?.trigger as AutomationTrigger | undefined);
    let policy = input.policy ?? (draft?.policy as AutomationPolicy | undefined);

    if (!language || !source || !trigger || !policy) {
      const host = await this.agent
        .get<{ summary: AutomationSummary; publishedSource: string | null; publishedPolicy: AutomationPolicy }>(
          `/v1/automations/detail?id=${encodeURIComponent(automationId)}&includeSource=true`,
        )
        .catch(() => null);
      if (!host) throw notFound('Automation');
      language ??= host.summary.language;
      source ??= host.publishedSource ?? '';
      trigger ??= host.summary.trigger;
      policy ??= host.publishedPolicy;
    }

    return this.agent.post<AutomationPreflightResult>('/v1/automations/preflight', {
      language,
      source,
      trigger,
      policy,
    });
  }
}
