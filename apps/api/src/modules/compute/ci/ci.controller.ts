// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CiRepository, CiUpdate, CiView } from '@servix/types';
import { ciUpdateSchema } from '@servix/validation';
import { RequireStepUp } from '../../../core/auth/step-up.js';
import { zod } from '../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../core/rbac/rbac.js';
import { SaveCiCommand } from './commands/save-ci.command.js';
import { CiQuery } from './queries/ci.query.js';
import { CiRepositoriesQuery } from './queries/ci-repositories.query.js';

@ApiTags('Servix Compute')
@Controller('compute/github-builds')
export class CiController {
  constructor(private view: CiQuery, private repositories: CiRepositoriesQuery, private save: SaveCiCommand) {}

  @Get()
  @RequirePermission('server:manage')
  @ApiOperation({ summary: 'Read GitHub build setup and current activity on this server' })
  status(): Promise<CiView> { return this.view.run(); }

  @Get('repositories')
  @RequirePermission('server:manage')
  @ApiOperation({ summary: 'Choose projects administered by the server GitHub account' })
  list(): Promise<CiRepository[]> { return this.repositories.run(); }

  @Post()
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Configure disposable GitHub Actions runners on this server' })
  update(@Body(zod(ciUpdateSchema)) input: CiUpdate): Promise<CiView> { return this.save.execute(input); }
}
