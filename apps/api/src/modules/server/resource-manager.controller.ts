// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ResourceManagerView, ResourcePolicy } from '@servix/types';
import { resourcePolicySchema } from '@servix/validation';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { SaveResourcePolicyCommand } from './commands/save-resource-policy.command.js';
import { ResourceManagerQuery } from './queries/resource-manager.query.js';

@ApiTags('My Server')
@Controller('server/resource-manager')
export class ResourceManagerController {
  constructor(private readonly view: ResourceManagerQuery, private readonly save: SaveResourcePolicyCommand) {}

  @Get()
  @RequirePermission('server:read')
  @ApiOperation({ summary: 'Read local pressure, resource consumers and managed background workloads' })
  get(): Promise<ResourceManagerView> {
    return this.view.run();
  }

  @Post()
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  @ApiOperation({ summary: 'Set local resource limits, quiet scheduling and development app sleep policy' })
  update(@Body(zod(resourcePolicySchema)) body: ResourcePolicy): Promise<ResourcePolicy> {
    return this.save.execute(body);
  }
}
