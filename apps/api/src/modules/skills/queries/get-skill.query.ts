// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { skillEntry, skillMarkdown } from '@servix/skills';
import type { SkillDetail } from '@servix/types';
import { notFound } from '../../../core/errors/problem.js';
import { SkillSettingsStore } from '../shared/skill-settings.js';

/** GET /skills/:source/:name — one skill with its SKILL.md. */
@Injectable()
export class GetSkillQuery {
  constructor(private readonly settings: SkillSettingsStore) {}

  async run(key: string): Promise<SkillDetail> {
    const e = skillEntry(key);
    if (!e) throw notFound('Skill');
    return { ...e, installed: (await this.settings.get()).installed.includes(key), markdown: skillMarkdown(key) ?? '' };
  }
}
