// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { SetInstalledSkillsCommand } from './commands/set-installed-skills.command.js';
import { SetSkillScriptsCommand } from './commands/set-skill-scripts.command.js';
import { UpdateSkillSourceCommand } from './commands/update-skill-source.command.js';
import { GetSkillQuery } from './queries/get-skill.query.js';
import { ListSkillUpdatesQuery } from './queries/list-skill-updates.query.js';
import { SkillUpstream } from './shared/skill-upstream.js';
import { ListSkillsQuery } from './queries/list-skills.query.js';
import { SkillSettingsStore } from './shared/skill-settings.js';
import { SkillsController } from './skills.controller.js';

@Module({
  controllers: [SkillsController],
  providers: [SkillSettingsStore, ListSkillsQuery, GetSkillQuery, SetInstalledSkillsCommand, SetSkillScriptsCommand, SkillUpstream, ListSkillUpdatesQuery, UpdateSkillSourceCommand],
  exports: [SkillSettingsStore],
})
export class SkillsModule {}
