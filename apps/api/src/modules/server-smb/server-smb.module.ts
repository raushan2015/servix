// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { ExportSmbConfigQuery } from './queries/export-smb-config.query.js';
import { ListSmbConnectionsQuery } from './queries/list-smb-connections.query.js';
import { ListSmbGroupsQuery } from './queries/list-smb-groups.query.js';
import { ListSmbSharesQuery } from './queries/list-smb-shares.query.js';
import { ListSmbUsersQuery } from './queries/list-smb-users.query.js';
import { SmbActivityQuery } from './queries/smb-activity.query.js';
import { SmbLogsQuery } from './queries/smb-logs.query.js';
import { SmbSettingsQuery } from './queries/smb-settings.query.js';
import { SmbShareAccessQuery } from './queries/smb-share-access.query.js';
import { SmbShareStorageQuery } from './queries/smb-share-storage.query.js';
import { SmbSummaryQuery } from './queries/smb-summary.query.js';
import { CreateSmbGroupCommand } from './commands/create-smb-group.command.js';
import { CreateSmbShareCommand } from './commands/create-smb-share.command.js';
import { CreateSmbUserCommand } from './commands/create-smb-user.command.js';
import { DeleteSmbGroupCommand } from './commands/delete-smb-group.command.js';
import { DeleteSmbShareCommand } from './commands/delete-smb-share.command.js';
import { DeleteSmbUserCommand } from './commands/delete-smb-user.command.js';
import { DisconnectSmbSessionCommand } from './commands/disconnect-smb-session.command.js';
import { FixSmbSharePermissionsCommand } from './commands/fix-smb-share-permissions.command.js';
import { ImportSmbConfigCommand } from './commands/import-smb-config.command.js';
import { InstallSambaCommand } from './commands/install-samba.command.js';
import { SetSmbGroupMembersCommand } from './commands/set-smb-group-members.command.js';
import { SetSmbShareEnabledCommand } from './commands/set-smb-share-enabled.command.js';
import { SmbServiceActionCommand } from './commands/smb-service-action.command.js';
import { UpdateSmbSettingsCommand } from './commands/update-smb-settings.command.js';
import { UpdateSmbShareCommand } from './commands/update-smb-share.command.js';
import { UpdateSmbUserCommand } from './commands/update-smb-user.command.js';
import { ServerSmbController } from './server-smb.controller.js';

@Module({ controllers: [ServerSmbController], providers: [ExportSmbConfigQuery, ListSmbConnectionsQuery, ListSmbGroupsQuery, ListSmbSharesQuery, ListSmbUsersQuery, SmbActivityQuery, SmbLogsQuery, SmbSettingsQuery, SmbShareAccessQuery, SmbShareStorageQuery, SmbSummaryQuery, CreateSmbGroupCommand, CreateSmbShareCommand, CreateSmbUserCommand, DeleteSmbGroupCommand, DeleteSmbShareCommand, DeleteSmbUserCommand, DisconnectSmbSessionCommand, FixSmbSharePermissionsCommand, ImportSmbConfigCommand, InstallSambaCommand, SetSmbGroupMembersCommand, SetSmbShareEnabledCommand, SmbServiceActionCommand, UpdateSmbSettingsCommand, UpdateSmbShareCommand, UpdateSmbUserCommand] })
export class ServerSmbModule {}
