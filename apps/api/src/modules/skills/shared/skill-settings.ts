// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import { skillEntry } from '@servix/skills';
import type { SkillSettings } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { TENANT_DB, type TenantDb } from '../../../core/database/tenant-db.js';
import { badRequest } from '../../../core/errors/problem.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

const KEY = 'skills';

/**
 * Which skills of the library are on the server, and whether their scripts come with them. What is chosen here
 * is put into the skill folders every AI agent on the server reads (host agent: runtime/skills.ts), so an agent
 * a person starts in a terminal has them as much as AI Chat.
 */
@Injectable()
export class SkillSettingsStore {
  constructor(
    @Inject(TENANT_DB) private readonly db: TenantDb,
    private readonly agent: HostAgentClient,
  ) {}

  async get(): Promise<SkillSettings> {
    const row = await this.db.setting.findFirst({ where: { key: KEY } });
    const v = (row?.value ?? {}) as Partial<SkillSettings>;
    return { allowScripts: v.allowScripts === true, installed: Array.isArray(v.installed) ? v.installed.filter((k) => !!skillEntry(k)) : [] };
  }

  /** Writes the change to the server first: what is recorded as installed is what is there. */
  async set(patch: Partial<SkillSettings>): Promise<SkillSettings> {
    const organizationId = currentOrgId();
    const value = { ...(await this.get()), ...patch };
    await this.agent.post('/v1/runtime/skills', { skills: value.installed, allowScripts: value.allowScripts }, 3 * 60_000);
    await this.db.setting.upsert({ where: { organizationId_key: { organizationId, key: KEY } }, create: { organizationId, key: KEY, value }, update: { value } });
    return value;
  }

  /** The same skills again, from the library as it is now (after a source was updated). */
  async again(): Promise<void> {
    const value = await this.get();
    if (value.installed.length) await this.agent.post('/v1/runtime/skills', { skills: value.installed, allowScripts: value.allowScripts }, 3 * 60_000);
  }
}

/** Known, Linux-usable skills only; duplicates dropped. */
export function checkSkills(keys: string[]): string[] {
  const unknown = keys.filter((k) => !skillEntry(k));
  if (unknown.length) throw badRequest('UNKNOWN_SKILL', `Unknown skill: ${unknown.join(', ')}`);
  const mac = keys.filter((k) => !skillEntry(k)!.linux);
  if (mac.length) throw badRequest('SKILL_NOT_SUPPORTED', `Only for macOS/Windows, not for a Linux server: ${mac.join(', ')}`);
  return [...new Set(keys)];
}
