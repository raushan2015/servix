// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, Header, HttpCode, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { generalSettingsSchema, updateCompanySchema, type GeneralSettingsInput, type UpdateCompanyInput } from '@servix/validation';
import { z } from 'zod';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
import { ClearCacheCommand } from './commands/clear-cache.command.js';
import { UpdateCompanyCommand } from './commands/update-company.command.js';
import { UpdateGeneralSettingsCommand } from './commands/update-general-settings.command.js';
import { ExportBackupQuery } from './queries/export-backup.query.js';
import { GetCompanyQuery } from './queries/get-company.query.js';
import { GetGeneralSettingsQuery } from './queries/get-general-settings.query.js';
import { auditQuerySchema, ListAuditLogsQuery, type AuditQuery } from './queries/list-audit-logs.query.js';
import { ListMembersQuery } from './queries/list-members.query.js';
import { SettingsActivityQuery } from './queries/settings-activity.query.js';
import { SettingsOverviewQuery } from './queries/settings-overview.query.js';

const limitQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(5) });

@ApiTags('Panel Settings')
@Controller('settings')
@RequirePermission('settings:manage')
export class SettingsController {
  constructor(
    private readonly overviewQuery: SettingsOverviewQuery,
    private readonly company: GetCompanyQuery,
    private readonly updateCompany: UpdateCompanyCommand,
    private readonly general: GetGeneralSettingsQuery,
    private readonly updateGeneral: UpdateGeneralSettingsCommand,
    private readonly members: ListMembersQuery,
    private readonly audit: ListAuditLogsQuery,
    private readonly activity: SettingsActivityQuery,
    private readonly clearCache: ClearCacheCommand,
    private readonly backup: ExportBackupQuery,
  ) {}

  @ApiOperation({ summary: 'Get the panel\'s status and system information' })
  @Get('overview')
  overview() {
    return this.overviewQuery.run();
  }

  @ApiOperation({ summary: 'Get the company profile' })
  @Get('company')
  getCompany() {
    return this.company.run();
  }

  @ApiOperation({ summary: 'Update the company profile' })
  @Patch('company')
  patchCompany(@Body(zod(updateCompanySchema)) body: UpdateCompanyInput) {
    return this.updateCompany.execute(body);
  }

  @ApiOperation({ summary: 'Get the general settings' })
  @Get('general')
  getGeneral() {
    return this.general.run();
  }

  @ApiOperation({ summary: 'Save the general settings' })
  @Put('general')
  putGeneral(@Body(zod(generalSettingsSchema)) body: GeneralSettingsInput) {
    return this.updateGeneral.execute(body);
  }

  @ApiOperation({ summary: 'List members' })
  @Get('members')
  listMembers() {
    return this.members.run();
  }

  @ApiOperation({ summary: 'List audit log events, newest first' })
  @Get('audit-logs')
  auditLogs(@Query(zod(auditQuerySchema)) q: AuditQuery) {
    return this.audit.run(q);
  }

  @ApiOperation({ summary: 'List recent configuration changes' })
  @Get('activity')
  recent(@Query(zod(limitQuery)) q: { limit: number }) {
    return this.activity.run(q.limit);
  }

  @ApiOperation({ summary: 'Clear the panel\'s cache' })
  @Post('cache/clear')
  @HttpCode(200)
  cache() {
    return this.clearCache.execute();
  }

  @ApiOperation({ summary: 'Export the panel\'s settings (JSON)' })
  @Get('backup')
  @Header('content-disposition', 'attachment; filename="servix-settings.json"')
  exportBackup() {
    return this.backup.run();
  }
}
