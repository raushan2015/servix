// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ClearCacheCommand } from './commands/clear-cache.command.js';
import { UpdateCompanyCommand } from './commands/update-company.command.js';
import { UpdateGeneralSettingsCommand } from './commands/update-general-settings.command.js';
import { ExportBackupQuery } from './queries/export-backup.query.js';
import { GetCompanyQuery } from './queries/get-company.query.js';
import { GetGeneralSettingsQuery } from './queries/get-general-settings.query.js';
import { ListAuditLogsQuery } from './queries/list-audit-logs.query.js';
import { ListMembersQuery } from './queries/list-members.query.js';
import { SettingsActivityQuery } from './queries/settings-activity.query.js';
import { SettingsOverviewQuery } from './queries/settings-overview.query.js';
import { SendTestEmailCommand } from './commands/send-test-email.command.js';
import { UpdateEmailServerCommand } from './commands/update-email-server.command.js';
import { UpdatePanelAddressCommand } from './commands/update-panel-address.command.js';
import { GetEmailServerQuery } from './queries/get-email-server.query.js';
import { GetPanelAddressQuery } from './queries/get-panel-address.query.js';
import { AddMemberCommand } from './commands/add-member.command.js';
import { RemoveMemberCommand } from './commands/remove-member.command.js';
import { ResetMemberPasswordCommand } from './commands/reset-member-password.command.js';
import { UpdateMemberCommand } from './commands/update-member.command.js';
import { CopyDatabaseCommand } from './commands/copy-database.command.js';
import { ListDatabaseCopiesQuery } from './queries/list-database-copies.query.js';
import { MembersController } from './members.controller.js';
import { ServerSettingsController } from './server-settings.controller.js';
import { SettingsController } from './settings.controller.js';

@Module({
  controllers: [SettingsController, ServerSettingsController, MembersController],
  providers: [
    SettingsOverviewQuery,
    GetCompanyQuery,
    UpdateCompanyCommand,
    GetGeneralSettingsQuery,
    UpdateGeneralSettingsCommand,
    ListMembersQuery,
    AddMemberCommand,
    UpdateMemberCommand,
    RemoveMemberCommand,
    ResetMemberPasswordCommand,
    ListAuditLogsQuery,
    SettingsActivityQuery,
    ClearCacheCommand,
    ExportBackupQuery,
    GetEmailServerQuery,
    UpdateEmailServerCommand,
    SendTestEmailCommand,
    GetPanelAddressQuery,
    UpdatePanelAddressCommand,
    ListDatabaseCopiesQuery,
    CopyDatabaseCommand,
  ],
})
export class SettingsModule {}
