// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { can } from '@servix/permissions';
import type { AutomationDraftPayload, AutomationPolicy, AutomationSummary, AutomationTrigger } from '@servix/types';
import { StepUpService } from '../../../../../core/auth/step-up.js';
import { RequestContextStore } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { problem } from '../../../../../core/errors/problem.js';

export interface DraftRecord {
  automationId: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  language: string;
  source: string;
  trigger: unknown;
  policy: unknown;
  note: string;
  createdById: string | null;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function draftToPayload(d: DraftRecord): AutomationDraftPayload {
  return {
    name: d.name,
    description: d.description,
    category: d.category as AutomationDraftPayload['category'],
    tags: d.tags,
    language: d.language as AutomationDraftPayload['language'],
    source: d.source,
    trigger: d.trigger as AutomationTrigger,
    policy: d.policy as AutomationPolicy,
    note: d.note || undefined,
  };
}

export function draftOnlySummary(d: DraftRecord): AutomationSummary {
  const trigger = d.trigger as AutomationTrigger;
  const policy = d.policy as AutomationPolicy;
  return {
    id: d.automationId,
    name: d.name,
    description: d.description,
    category: d.category as AutomationSummary['category'],
    tags: d.tags,
    language: d.language as AutomationSummary['language'],
    state: 'draft',
    enabled: false,
    privileged: policy.runAs === 'root',
    hasDraftChanges: true,
    publishedVersion: null,
    currentVersionId: null,
    trigger,
    runAs: policy.runAs,
    lastRun: null,
    nextRun: null,
    runningCount: 0,
    legacyJob: false,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

/**
 * Shared RBAC + step-up policy helper for Automation queries and commands.
 */
@Injectable()
export class AutomationAccess {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly stepUp: StepUpService,
  ) {}

  canReadSourceAndLogs(): boolean {
    const ctx = RequestContextStore.get();
    if (!ctx?.role || ctx.readOnlyKey) return false;
    return can(ctx.role, 'automation:read_logs', { hostOwner: ctx.hostOwner === true });
  }

  async assertPrivileged(): Promise<void> {
    const ctx = RequestContextStore.get();
    if (!ctx?.role) throw problem(403, 'FORBIDDEN', 'Authentication required');
    if (can(ctx.role, 'automation:privileged', { hostOwner: ctx.hostOwner === true })) return;

    if (ctx.role === 'admin' && ctx.hostOwner === true) {
      const setting = await this.db.setting.findFirst({ where: { key: 'automation.policy' } });
      const val = (setting?.value ?? {}) as { allowAdminPrivileged?: boolean };
      if (val.allowAdminPrivileged === true) return;
    }
    throw problem(
      403,
      'PRIVILEGED_AUTOMATION_FORBIDDEN',
      'Root or privileged script automations require the automation:privileged permission',
    );
  }

  async assertStepUp(): Promise<void> {
    const ctx = RequestContextStore.get();
    if (!(await this.stepUp.until(ctx?.sessionId))) {
      throw problem(403, 'STEP_UP_REQUIRED', 'Confirm your password to continue');
    }
  }
}
