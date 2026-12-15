// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { skillCatalog, skillSources } from '@servix/skills';
import type { SkillLibrary } from '@servix/types';
import { SkillSettingsStore } from '../shared/skill-settings.js';

/** GET /skills — the library, with what is on this server. */
@Injectable()
export class ListSkillsQuery {
  constructor(private readonly settings: SkillSettingsStore) {}

  async run(): Promise<SkillLibrary> {
    const settings = await this.settings.get();
    const installed = new Set(settings.installed);
    return { skills: skillCatalog().map((s) => ({ ...s, installed: installed.has(s.key) })), settings, sources: skillSources() };
  }
}
