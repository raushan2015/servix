// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AutomationCapabilities,
  AutomationDetail,
  AutomationExportBundle,
  AutomationImportResult,
  AutomationLogChunk,
  AutomationNotificationRule,
  AutomationPreflightResult,
  AutomationRunStarted,
  AutomationRunsPage,
  AutomationSecretMeta,
  AutomationsOverview,
  AutomationStopResult,
  AutomationSummary,
  AutomationTemplate,
  AutomationVersion,
  SystemCronJob,
} from '@servix/types';
import {
  automationIdParamSchema,
  automationNotificationRuleSchema,
  automationRunIdParamSchema,
  automationSecretIdParamSchema,
  createAutomationSchema,
  createAutomationSecretSchema,
  enableAutomationSchema,
  exportAutomationsQuerySchema,
  importAutomationsSchema,
  listAutomationsQuerySchema,
  listRunsQuerySchema,
  preflightAutomationSchema,
  publishAutomationSchema,
  restoreVersionSchema,
  runAutomationSchema,
  runLogQuerySchema,
  updateAutomationDraftSchema,
  updateAutomationSecretSchema,
} from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { CreateAutomationCommand } from './commands/create-automation.command.js';
import { CreateSecretCommand } from './commands/create-secret.command.js';
import { DeleteAutomationCommand } from './commands/delete-automation.command.js';
import { DeleteSecretCommand } from './commands/delete-secret.command.js';
import { EnableAutomationCommand } from './commands/enable-automation.command.js';
import { ImportAutomationsCommand } from './commands/import-automations.command.js';
import { PreflightAutomationCommand } from './commands/preflight-automation.command.js';
import { PublishAutomationCommand } from './commands/publish-automation.command.js';
import { RestoreVersionCommand } from './commands/restore-version.command.js';
import { RunAutomationCommand } from './commands/run-automation.command.js';
import { SaveNotificationRuleCommand } from './commands/save-notification-rule.command.js';
import { StopRunCommand } from './commands/stop-run.command.js';
import { UpdateAutomationDraftCommand } from './commands/update-automation-draft.command.js';
import { UpdateSecretCommand } from './commands/update-secret.command.js';
import { ExportAutomationsQuery } from './queries/export-automations.query.js';
import { GetAutomationQuery } from './queries/get-automation.query.js';
import { GetCapabilitiesQuery } from './queries/get-capabilities.query.js';
import { GetRunLogQuery } from './queries/get-run-log.query.js';
import { ListAutomationsQuery } from './queries/list-automations.query.js';
import { ListRunsQuery } from './queries/list-runs.query.js';
import { ListSecretsQuery } from './queries/list-secrets.query.js';
import { ListSystemJobsQuery } from './queries/list-system-jobs.query.js';
import { ListTemplatesQuery } from './queries/list-templates.query.js';
import { ListVersionsQuery } from './queries/list-versions.query.js';

/**
 * Settings › System & Maintenance › Automation.
 * Granular `automation:*` RBAC enforced per endpoint; publishing scripts and
 * running/enabling privileged (`root`) automations additionally require step-up.
 */
@ApiTags('Server Settings › Automation')
@Controller('server/automations')
export class ServerAutomationsController {
  constructor(
    private readonly listQ: ListAutomationsQuery,
    private readonly detailQ: GetAutomationQuery,
    private readonly runsQ: ListRunsQuery,
    private readonly logQ: GetRunLogQuery,
    private readonly versionsQ: ListVersionsQuery,
    private readonly capsQ: GetCapabilitiesQuery,
    private readonly systemJobsQ: ListSystemJobsQuery,
    private readonly exportQ: ExportAutomationsQuery,
    private readonly templatesQ: ListTemplatesQuery,
    private readonly secretsQ: ListSecretsQuery,
    private readonly createCmd: CreateAutomationCommand,
    private readonly updateDraftCmd: UpdateAutomationDraftCommand,
    private readonly preflightCmd: PreflightAutomationCommand,
    private readonly publishCmd: PublishAutomationCommand,
    private readonly enableCmd: EnableAutomationCommand,
    private readonly runCmd: RunAutomationCommand,
    private readonly stopRunCmd: StopRunCommand,
    private readonly restoreCmd: RestoreVersionCommand,
    private readonly deleteCmd: DeleteAutomationCommand,
    private readonly importCmd: ImportAutomationsCommand,
    private readonly createSecretCmd: CreateSecretCommand,
    private readonly updateSecretCmd: UpdateSecretCommand,
    private readonly deleteSecretCmd: DeleteSecretCommand,
    private readonly saveNotifCmd: SaveNotificationRuleCommand,
  ) {}

  @ApiOperation({ summary: 'List automations with summary KPIs, schedule status and last run' })
  @Get()
  @RequirePermission('automation:read')
  list(@Query(zod(listAutomationsQuerySchema)) q: z.infer<typeof listAutomationsQuerySchema>): Promise<AutomationsOverview> {
    return this.listQ.run(q);
  }

  @ApiOperation({ summary: 'Create a new unpublished automation draft' })
  @Post()
  @HttpCode(201)
  @RequirePermission('automation:edit')
  create(@Body(zod(createAutomationSchema)) body: z.infer<typeof createAutomationSchema>): Promise<AutomationSummary> {
    return this.createCmd.execute(body);
  }

  @ApiOperation({ summary: 'Inspect host interpreters, cron daemon, timezone and allowlisted users' })
  @Get('capabilities')
  @RequirePermission('automation:read')
  capabilities(): Promise<AutomationCapabilities> {
    return this.capsQ.run();
  }

  @ApiOperation({ summary: 'List external unmanaged Linux cron jobs (read-only)' })
  @Get('system-jobs')
  @RequirePermission('automation:read')
  systemJobs(): Promise<SystemCronJob[]> {
    return this.systemJobsQ.run();
  }

  @ApiOperation({ summary: 'List curated server automation templates' })
  @Get('templates')
  @RequirePermission('automation:read')
  templates(): AutomationTemplate[] {
    return this.templatesQ.run();
  }

  @ApiOperation({ summary: 'List automation secret references (values are never returned)' })
  @Get('secrets')
  @RequirePermission('automation:edit')
  listSecrets(): Promise<AutomationSecretMeta[]> {
    return this.secretsQ.run();
  }

  @ApiOperation({ summary: 'Create a sealed automation secret' })
  @Post('secrets')
  @HttpCode(201)
  @RequirePermission('automation:secrets')
  @RequireStepUp()
  createSecret(
    @Body(zod(createAutomationSecretSchema)) body: z.infer<typeof createAutomationSecretSchema>,
  ): Promise<AutomationSecretMeta> {
    return this.createSecretCmd.execute(body);
  }

  @ApiOperation({ summary: 'Rotate or update an automation secret' })
  @Patch('secrets/:secretId')
  @RequirePermission('automation:secrets')
  @RequireStepUp()
  updateSecret(
    @Param(zod(automationSecretIdParamSchema)) p: z.infer<typeof automationSecretIdParamSchema>,
    @Body(zod(updateAutomationSecretSchema)) body: z.infer<typeof updateAutomationSecretSchema>,
  ): Promise<AutomationSecretMeta> {
    return this.updateSecretCmd.execute(p.secretId, body);
  }

  @ApiOperation({ summary: 'Delete an automation secret' })
  @Delete('secrets/:secretId')
  @RequirePermission('automation:secrets')
  @RequireStepUp()
  deleteSecret(
    @Param(zod(automationSecretIdParamSchema)) p: z.infer<typeof automationSecretIdParamSchema>,
  ): Promise<{ ok: true }> {
    return this.deleteSecretCmd.execute(p.secretId);
  }

  @ApiOperation({ summary: 'List paginated execution history across automations' })
  @Get('runs')
  @RequirePermission('automation:read')
  listAllRuns(@Query(zod(listRunsQuerySchema)) q: z.infer<typeof listRunsQuerySchema>): Promise<AutomationRunsPage> {
    return this.runsQ.run(q);
  }

  @ApiOperation({ summary: 'Read incremental chunked log output for an execution' })
  @Get('runs/:runId/log')
  @RequirePermission('automation:read_logs')
  runLog(
    @Param(zod(automationRunIdParamSchema)) p: z.infer<typeof automationRunIdParamSchema>,
    @Query(zod(runLogQuerySchema)) q: z.infer<typeof runLogQuerySchema>,
  ): Promise<AutomationLogChunk> {
    return this.logQ.run(p.runId, q);
  }

  @ApiOperation({ summary: 'Stop a specific running execution by run ID' })
  @Post('runs/:runId/stop')
  @HttpCode(200)
  @RequirePermission('automation:run')
  stopRun(@Param(zod(automationRunIdParamSchema)) p: z.infer<typeof automationRunIdParamSchema>): Promise<AutomationStopResult> {
    return this.stopRunCmd.execute(p.runId);
  }

  @ApiOperation({ summary: 'Export selected non-secret automation definitions' })
  @Get('export')
  @RequirePermission('automation:read_logs')
  exportAutomations(
    @Query(zod(exportAutomationsQuerySchema)) q: z.infer<typeof exportAutomationsQuerySchema>,
  ): Promise<AutomationExportBundle> {
    return this.exportQ.run(q.ids);
  }

  @ApiOperation({ summary: 'Import scripts, JSON definitions or cron lines as disabled drafts' })
  @Post('import')
  @HttpCode(200)
  @RequirePermission('automation:edit')
  importAutomations(
    @Body(zod(importAutomationsSchema)) body: z.infer<typeof importAutomationsSchema>,
  ): Promise<AutomationImportResult> {
    return this.importCmd.execute(body);
  }

  @ApiOperation({ summary: 'Get automation details, published state, versions and draft' })
  @Get(':id')
  @RequirePermission('automation:read')
  detail(@Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>): Promise<AutomationDetail> {
    return this.detailQ.run(p.id);
  }

  @ApiOperation({ summary: 'Save edits to an automation draft without altering the published version' })
  @Patch(':id')
  @RequirePermission('automation:edit')
  updateDraft(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Body(zod(updateAutomationDraftSchema)) body: z.infer<typeof updateAutomationDraftSchema>,
  ): Promise<AutomationSummary> {
    return this.updateDraftCmd.execute(p.id, body);
  }

  @ApiOperation({ summary: 'Delete an automation and its published versions' })
  @Delete(':id')
  @RequirePermission('automation:publish')
  remove(@Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>): Promise<{ ok: true }> {
    return this.deleteCmd.execute(p.id);
  }

  @ApiOperation({ summary: 'Run non-executing preflight syntax, interpreter and schedule checks' })
  @Post(':id/preflight')
  @HttpCode(200)
  @RequirePermission('automation:edit')
  preflight(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Body(zod(preflightAutomationSchema)) body: z.infer<typeof preflightAutomationSchema>,
  ): Promise<AutomationPreflightResult> {
    return this.preflightCmd.execute(p.id, body);
  }

  @ApiOperation({ summary: 'Validate draft, publish an immutable script version and reconcile crontab' })
  @Post(':id/publish')
  @HttpCode(200)
  @RequirePermission('automation:publish')
  @RequireStepUp()
  publish(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Body(zod(publishAutomationSchema)) body: z.infer<typeof publishAutomationSchema>,
  ): Promise<{ summary: AutomationSummary; version: AutomationVersion }> {
    return this.publishCmd.execute(p.id, body);
  }

  @ApiOperation({ summary: 'Enable or disable scheduled triggers for an automation' })
  @Post(':id/enable')
  @HttpCode(200)
  @RequirePermission('automation:publish')
  enable(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Body(zod(enableAutomationSchema)) body: z.infer<typeof enableAutomationSchema>,
  ): Promise<AutomationSummary> {
    return this.enableCmd.execute(p.id, body);
  }

  @ApiOperation({ summary: 'Request a durable manual execution on the host' })
  @Post(':id/run')
  @HttpCode(200)
  @RequirePermission('automation:run')
  runNow(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Body(zod(runAutomationSchema)) body: z.infer<typeof runAutomationSchema>,
  ): Promise<AutomationRunStarted> {
    return this.runCmd.execute(p.id, body);
  }

  @ApiOperation({ summary: 'List paginated execution history for one automation' })
  @Get(':id/runs')
  @RequirePermission('automation:read')
  listRuns(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Query(zod(listRunsQuerySchema)) q: z.infer<typeof listRunsQuerySchema>,
  ): Promise<AutomationRunsPage> {
    return this.runsQ.run(q, p.id);
  }

  @ApiOperation({ summary: 'List immutable published versions of an automation' })
  @Get(':id/versions')
  @RequirePermission('automation:read')
  listVersions(@Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>): Promise<AutomationVersion[]> {
    return this.versionsQ.run(p.id);
  }

  @ApiOperation({ summary: 'Restore an earlier immutable version into a draft for review' })
  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermission('automation:edit')
  restoreVersion(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Body(zod(restoreVersionSchema)) body: z.infer<typeof restoreVersionSchema>,
  ): Promise<AutomationSummary> {
    return this.restoreCmd.execute(p.id, body);
  }

  @ApiOperation({ summary: 'Save per-automation notification rules' })
  @Put(':id/notifications')
  @RequirePermission('automation:edit')
  saveNotificationRule(
    @Param(zod(automationIdParamSchema)) p: z.infer<typeof automationIdParamSchema>,
    @Body(zod(automationNotificationRuleSchema)) body: z.infer<typeof automationNotificationRuleSchema>,
  ): Promise<AutomationNotificationRule> {
    return this.saveNotifCmd.execute(p.id, body);
  }
}
