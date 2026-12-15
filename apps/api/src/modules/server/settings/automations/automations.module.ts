// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ServerAutomationsController } from './automations.controller.js';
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
import { AutomationEventPoller } from './handlers/automation-event-poller.js';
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
import { AutomationAccess } from './shared/automation-access.js';

@Module({
  controllers: [ServerAutomationsController],
  providers: [
    AutomationAccess,
    AutomationEventPoller,
    ListAutomationsQuery,
    GetAutomationQuery,
    ListRunsQuery,
    GetRunLogQuery,
    ListVersionsQuery,
    GetCapabilitiesQuery,
    ListSystemJobsQuery,
    ExportAutomationsQuery,
    ListTemplatesQuery,
    ListSecretsQuery,
    CreateAutomationCommand,
    UpdateAutomationDraftCommand,
    PreflightAutomationCommand,
    PublishAutomationCommand,
    EnableAutomationCommand,
    RunAutomationCommand,
    StopRunCommand,
    RestoreVersionCommand,
    DeleteAutomationCommand,
    ImportAutomationsCommand,
    CreateSecretCommand,
    UpdateSecretCommand,
    DeleteSecretCommand,
    SaveNotificationRuleCommand,
  ],
})
export class ServerAutomationsModule {}
