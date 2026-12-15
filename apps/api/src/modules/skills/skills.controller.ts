// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { freshQuerySchema, skillListSchema, skillScriptsSchema, type SkillListInput } from '@servix/validation';
import { z } from 'zod';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { SetInstalledSkillsCommand } from './commands/set-installed-skills.command.js';
import { SetSkillScriptsCommand } from './commands/set-skill-scripts.command.js';
import { UpdateSkillSourceCommand } from './commands/update-skill-source.command.js';
import { GetSkillQuery } from './queries/get-skill.query.js';
import { ListSkillUpdatesQuery } from './queries/list-skill-updates.query.js';
import { ListSkillsQuery } from './queries/list-skills.query.js';

const segment = z.string().regex(/^[a-z0-9._-]{1,80}$/).meta({ example: 'hermes-agent' });

/**
 * AI › Skills: the library of skills, and which of them are on the server for every AI agent there. An agent runs
 * as root on the server and a skill tells it what to do, so all of it is the server owner's: server:manage.
 */
@ApiTags('Skills')
@Controller('skills')
@RequirePermission('server:manage')
export class SkillsController {
  constructor(
    private readonly list: ListSkillsQuery,
    private readonly get: GetSkillQuery,
    private readonly installed: SetInstalledSkillsCommand,
    private readonly scripts: SetSkillScriptsCommand,
    private readonly updates: ListSkillUpdatesQuery,
    private readonly updateSource: UpdateSkillSourceCommand,
  ) {}

  @ApiOperation({ summary: 'List the skills library, with what is installed' })
  @Get()
  library() {
    return this.list.run();
  }

  @ApiOperation({ summary: 'Set the skills installed on the server' })
  @Put('installed')
  setInstalled(@Body(zod(skillListSchema)) body: SkillListInput) {
    return this.installed.execute(body.skills);
  }

  @ApiOperation({ summary: 'Install skills with their scripts, or without' })
  @Put('scripts')
  setScripts(@Body(zod(skillScriptsSchema)) body: z.infer<typeof skillScriptsSchema>) {
    return this.scripts.execute(body.allow);
  }

  @ApiOperation({ summary: 'List skill sources with their updates' })
  @Get('updates')
  listUpdates(@Query(zod(freshQuerySchema)) { fresh }: z.infer<typeof freshQuerySchema>) {
    return this.updates.run(fresh === 'true');
  }

  @ApiOperation({ summary: 'Update a skill source to its newest copy' })
  @Post('updates/:source')
  update(@Param('source', zod(segment)) source: string) {
    return this.updateSource.execute(source);
  }

  @ApiOperation({ summary: 'Get a skill with its SKILL.md' })
  @Get(':source/:name')
  one(@Param('source', zod(segment)) source: string, @Param('name', zod(segment)) name: string) {
    return this.get.run(`${source}/${name}`);
  }
}
