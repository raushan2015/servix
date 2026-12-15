// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { SkillSettings } from '@servix/types';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { SkillSettingsStore } from '../shared/skill-settings.js';

/**
 * PUT /skills/scripts — install skills with their scripts (Python, shell, JS)
 * or without. Off by default: scripts are third-party code an agent may run, as root on the server.
 */
@Injectable()
export class SetSkillScriptsCommand {
  constructor(
    private readonly settings: SkillSettingsStore,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(allow: boolean): Promise<SkillSettings> {
    const next = await this.settings.set({ allowScripts: allow });
    this.bus.emit('skills.updated', { orgId: currentOrgId(), actor: currentActor(), scope: 'scripts', allowScripts: allow });
    return next;
  }
}
