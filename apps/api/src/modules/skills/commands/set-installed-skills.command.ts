// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SkillSettings } from '@servix/types';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { checkSkills, SkillSettingsStore } from '../shared/skill-settings.js';

/** PUT /skills/installed — the skills on the server: every AI agent there finds them. */
@Injectable()
export class SetInstalledSkillsCommand {
  constructor(
    private readonly settings: SkillSettingsStore,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(skills: string[]): Promise<SkillSettings> {
    const next = await this.settings.set({ installed: checkSkills(skills) });
    this.bus.emit('skills.updated', { orgId: currentOrgId(), actor: currentActor(), scope: 'installed', count: next.installed.length });
    return next;
  }
}
