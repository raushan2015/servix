// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  upsGlobalSettingsSchema,
  upsRemoveDeviceSchema,
  upsOverviewQuerySchema,
  upsQuickActionSchema,
  upsSaveDeviceSchema,
} from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { DiscoverUpsQuery } from './queries/discover-ups.query.js';
import { UpsOverviewQuery } from './queries/ups-overview.query.js';
import { RunUpsActionCommand } from './commands/run-ups-action.command.js';
import { SaveUpsCommand } from './commands/save-ups.command.js';
import { SaveUpsGlobalCommand } from './commands/save-ups-global.command.js';

@ApiTags('Server Settings › UPS')
@Controller('server/ups')
export class ServerUpsController {
  constructor(
    private readonly overviewQ: UpsOverviewQuery,
    private readonly discoverQ: DiscoverUpsQuery,
    private readonly saveCmd: SaveUpsCommand,
    private readonly actionCmd: RunUpsActionCommand,
    private readonly globalCmd: SaveUpsGlobalCommand,
  ) {}

  @ApiOperation({ summary: 'Get UPS overview, devices, and metrics' })
  @Get()
  @RequirePermission('server:read')
  overview(@Query(zod(upsOverviewQuerySchema)) q: z.infer<typeof upsOverviewQuerySchema>) {
    return this.overviewQ.run(q.deviceId, q.timeRange);
  }

  @ApiOperation({ summary: 'Discover UPS devices on the NUT server and the local USB bus' })
  @Get('discover')
  @RequirePermission('server:read')
  discover() {
    return this.discoverQ.run();
  }

  @ApiOperation({ summary: 'Save or update a UPS device' })
  @Post('save')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  save(@Body(zod(upsSaveDeviceSchema)) body: z.infer<typeof upsSaveDeviceSchema>) {
    return this.saveCmd.execute(body);
  }

  @ApiOperation({ summary: 'Execute a quick UPS action (test, calibration, outlet control)' })
  @Post('action')
  @HttpCode(200)
  @RequirePermission('server:operate')
  @RequireStepUp()
  action(@Body(zod(upsQuickActionSchema)) body: z.infer<typeof upsQuickActionSchema>) {
    return this.actionCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove a UPS device' })
  @Post('remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  remove(@Body(zod(upsRemoveDeviceSchema)) body: z.infer<typeof upsRemoveDeviceSchema>) {
    return this.saveCmd.remove(body.id);
  }

  @ApiOperation({ summary: 'Update UPS monitoring and discovery settings' })
  @Post('global')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  saveGlobal(@Body(zod(upsGlobalSettingsSchema)) body: z.infer<typeof upsGlobalSettingsSchema>) {
    return this.globalCmd.execute(body);
  }
}
