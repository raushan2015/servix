// Author: RAUSHAN KUMAR CHAUDHARY
import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  AutomationCapabilities,
  AutomationCategory,
  AutomationImportResult,
  AutomationLanguage,
  AutomationPolicy,
  AutomationSummary,
  AutomationTrigger,
} from '@servix/types';
import { automationCategory, type importAutomationsSchema, parseCron } from '@servix/validation';
import type { z } from 'zod';
import { currentActor, currentOrgId } from '../../../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../../../core/database/tenant-db.js';
import { badRequest } from '../../../../../core/errors/problem.js';
import { DomainEventBus } from '../../../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../../../core/host-agent/host-agent.client.js';
import { draftOnlySummary } from '../shared/automation-access.js';

function detectLanguage(filename: string | undefined, source: string, explicit?: AutomationLanguage): AutomationLanguage {
  if (explicit) return explicit;
  const lower = (filename ?? '').toLowerCase();
  if (lower.endsWith('.py')) return 'python3';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'node';
  if (lower.endsWith('.bash')) return 'bash';
  if (lower.endsWith('.sh')) return 'sh';
  const firstLine = source.split('\n')[0] ?? '';
  if (/python3/i.test(firstLine)) return 'python3';
  if (/node/i.test(firstLine)) return 'node';
  if (/bash/i.test(firstLine)) return 'bash';
  return 'sh';
}

function defaultPolicy(runAs: string): AutomationPolicy {
  return {
    runAs,
    workingDirectory: '/tmp',
    args: [],
    variables: [],
    secretBindings: [],
    timeoutSec: 600,
    overlapPolicy: 'skip',
    maxParallel: 1,
    retryCount: 0,
    retryDelaySec: 30,
    logRetentionCount: 50,
    logRetentionDays: 30,
    maxLogBytes: 1024 * 1024,
  };
}

/** POST /server/automations/import — import scripts, JSON exports, or cron lines as disabled drafts. */
@Injectable()
export class ImportAutomationsCommand {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: z.infer<typeof importAutomationsSchema>): Promise<AutomationImportResult> {
    const caps = await this.agent.get<AutomationCapabilities>('/v1/automations/capabilities').catch(() => null);
    const defaultRunAs = caps?.defaultRunAs ?? 'servix';
    const text = input.text.trim();
    const warnings: string[] = [];

    const items: Array<{
      name: string;
      description: string;
      category: AutomationCategory;
      tags: string[];
      language: AutomationLanguage;
      source: string;
      trigger: AutomationTrigger;
      policy: AutomationPolicy;
    }> = [];

    const format =
      input.format === 'auto'
        ? text.startsWith('{') || text.startsWith('[')
          ? 'json'
          : input.filename && /\.(sh|bash|py|js|mjs)$/i.test(input.filename)
            ? 'script'
            : text.startsWith('#!')
              ? 'script'
              : 'cron'
        : input.format;

    if (format === 'json') {
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw badRequest('INVALID_IMPORT', 'Imported file is not valid JSON');
      }
      const list = Array.isArray(parsed)
        ? parsed
        : ((parsed as { automations?: unknown[]; jobs?: unknown[] }).automations ??
            (parsed as { jobs?: unknown[] }).jobs);
      if (!Array.isArray(list) || !list.length) {
        throw badRequest('INVALID_IMPORT', 'No automations or jobs found in JSON payload');
      }
      for (const raw of list.slice(0, 100)) {
        const o = raw as Record<string, unknown>;
        const cat = automationCategory.safeParse(o.category);
        const source = String(o.source ?? o.command ?? '').trim();
        if (!source) continue;
        const rawSchedule = typeof o.schedule === 'string' ? o.schedule.trim() : null;
        const trigger: AutomationTrigger =
          o.trigger && typeof o.trigger === 'object'
            ? { ...(o.trigger as AutomationTrigger), enabled: false }
            : rawSchedule
              ? {
                  type: rawSchedule === '@reboot' ? 'boot' : 'cron',
                  expression: rawSchedule === '@reboot' ? null : rawSchedule,
                  runAt: null,
                  timezone: null,
                  enabled: false,
                  catchUpPolicy: 'skip',
                  maxCatchUp: 1,
                }
              : {
                  type: 'manual',
                  expression: null,
                  runAt: null,
                  timezone: null,
                  enabled: false,
                  catchUpPolicy: 'skip',
                  maxCatchUp: 1,
                };
        items.push({
          name: String(o.name ?? 'Imported Automation').trim().slice(0, 80) || 'Imported Automation',
          description: String(o.description ?? 'Imported draft').slice(0, 400),
          category: cat.success ? cat.data : 'custom',
          tags: ['imported'],
          language: detectLanguage(undefined, source, o.language as AutomationLanguage | undefined),
          source,
          trigger,
          policy: defaultPolicy(defaultRunAs),
        });
      }
    } else if (format === 'script') {
      const baseName = (input.filename ?? 'imported-script').replace(/\.[^.]+$/, '').slice(0, 80) || 'imported-script';
      items.push({
        name: baseName,
        description: input.filename ? `Imported from ${input.filename}` : 'Imported script',
        category: 'custom',
        tags: ['imported'],
        language: detectLanguage(input.filename, text, input.language),
        source: text,
        trigger: {
          type: 'manual',
          expression: null,
          runAt: null,
          timezone: null,
          enabled: false,
          catchUpPolicy: 'skip',
          maxCatchUp: 1,
        },
        policy: defaultPolicy(defaultRunAs),
      });
    } else {
      for (const raw of text.split('\n')) {
        const line = raw.trim();
        if (!line || line.startsWith('#') || /^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(line)) continue;
        const m = /^(@\w+|(?:\S+\s+){4}\S+)\s+(.+)$/.exec(line);
        if (!m) {
          warnings.push(`Skipped unrecognized line: ${line.slice(0, 60)}`);
          continue;
        }
        const schedule = m[1]!;
        const cmd = m[2]!;
        try {
          parseCron(schedule);
        } catch {
          warnings.push(`Skipped invalid schedule: ${schedule}`);
          continue;
        }
        const name = (cmd.split(/\s+/)[0] ?? 'cron-job').split('/').pop()!.slice(0, 80) || 'cron-job';
        items.push({
          name,
          description: 'Imported from crontab (disabled draft)',
          category: 'custom',
          tags: ['imported'],
          language: 'sh',
          source: `#!/bin/sh\n${cmd}\n`,
          trigger: {
            type: schedule === '@reboot' ? 'boot' : 'cron',
            expression: schedule === '@reboot' ? null : schedule,
            runAt: null,
            timezone: null,
            enabled: false,
            catchUpPolicy: 'skip',
            maxCatchUp: 1,
          },
          policy: defaultPolicy(defaultRunAs),
        });
      }
    }

    if (!items.length) {
      throw badRequest('INVALID_IMPORT', 'No valid scripts or schedules were found to import');
    }

    const actor = currentActor();
    const created: AutomationSummary[] = [];
    for (const item of items) {
      const automationId = randomBytes(6).toString('hex');
      const row = await this.db.automationDraft.create({
        data: {
          organizationId: currentOrgId(),
          automationId,
          name: item.name,
          description: item.description,
          category: item.category,
          tags: item.tags,
          language: item.language,
          source: item.source,
          trigger: item.trigger as object,
          policy: item.policy as object,
          note: 'Imported as disabled draft — review before publishing',
          createdById: actor.id,
          updatedById: actor.id,
        },
      });
      created.push(draftOnlySummary(row));
    }

    this.bus.emit('automation.imported', {
      orgId: currentOrgId(),
      actor,
      count: created.length,
    });
    return { imported: created.length, automations: created, warnings };
  }
}
