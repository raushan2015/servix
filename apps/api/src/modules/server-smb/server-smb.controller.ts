// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  smbConfigSchema,
  smbDisconnectSchema,
  smbGroupNameSchema,
  smbGroupSchema,
  smbServiceSchema,
  smbSettingsSchema,
  smbShareEnableSchema,
  smbShareNameSchema,
  smbShareSchema,
  smbUserCreateSchema,
  smbUserDeleteSchema,
  smbUserUpdateSchema,
} from '@servix/validation';
import { z } from 'zod';
import { RequireStepUp } from '../../core/auth/step-up.js';
import { zod } from '../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../core/rbac/rbac.js';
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

const shareParam = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}$/, 'Invalid share').meta({ example: 'media' });
const activityQuery = z.object({ limit: z.coerce.number().int().min(1).max(200).default(20), share: shareParam.optional() });
const logsQuery = z.object({ tail: z.coerce.number().int().min(10).max(2000).default(200) });

/**
 * My Server › SMB Shares (Samba on the host). Reads: server:read. Changes:
 * server:manage (owner). Anything that exposes data on the network, handles
 * passwords or rewrites Samba's configuration also needs step-up.
 */
@ApiTags('SMB Shares')
@Controller('server/smb')
export class ServerSmbController {
  constructor(
    private readonly summaryQ: SmbSummaryQuery,
    private readonly sharesQ: ListSmbSharesQuery,
    private readonly accessQ: SmbShareAccessQuery,
    private readonly storageQ: SmbShareStorageQuery,
    private readonly connectionsQ: ListSmbConnectionsQuery,
    private readonly usersQ: ListSmbUsersQuery,
    private readonly groupsQ: ListSmbGroupsQuery,
    private readonly activityQ: SmbActivityQuery,
    private readonly logsQ: SmbLogsQuery,
    private readonly settingsQ: SmbSettingsQuery,
    private readonly exportQ: ExportSmbConfigQuery,
    private readonly installCmd: InstallSambaCommand,
    private readonly serviceCmd: SmbServiceActionCommand,
    private readonly createShareCmd: CreateSmbShareCommand,
    private readonly updateShareCmd: UpdateSmbShareCommand,
    private readonly enableShareCmd: SetSmbShareEnabledCommand,
    private readonly deleteShareCmd: DeleteSmbShareCommand,
    private readonly permissionsCmd: FixSmbSharePermissionsCommand,
    private readonly disconnectCmd: DisconnectSmbSessionCommand,
    private readonly createUserCmd: CreateSmbUserCommand,
    private readonly updateUserCmd: UpdateSmbUserCommand,
    private readonly deleteUserCmd: DeleteSmbUserCommand,
    private readonly createGroupCmd: CreateSmbGroupCommand,
    private readonly membersCmd: SetSmbGroupMembersCommand,
    private readonly deleteGroupCmd: DeleteSmbGroupCommand,
    private readonly settingsCmd: UpdateSmbSettingsCommand,
    private readonly importCmd: ImportSmbConfigCommand,
  ) {}

  // ── Reads ──
  @ApiOperation({ summary: 'Get the Samba summary: service state and totals' })
  @Get()
  @RequirePermission('server:read')
  summary() {
    return this.summaryQ.run();
  }

  @ApiOperation({ summary: 'List shares with live connection counts' })
  @Get('shares')
  @RequirePermission('server:read')
  shares() {
    return this.sharesQ.run();
  }

  @ApiOperation({ summary: 'Get who can open a share, by access level' })
  @Get('shares/:name/access')
  @RequirePermission('server:read')
  access(@Param('name', zod(shareParam)) name: string) {
    return this.accessQ.run(name);
  }

  @ApiOperation({ summary: 'Get the size of a share and of its filesystem' })
  @Get('shares/:name/storage')
  @RequirePermission('server:read')
  storage(@Param('name', zod(shareParam)) name: string) {
    return this.storageQ.run(name);
  }

  @ApiOperation({ summary: 'List the clients connected now' })
  @Get('connections')
  @RequirePermission('server:read')
  connections() {
    return this.connectionsQ.run();
  }

  @ApiOperation({ summary: 'List Samba users and the shares they can open' })
  @Get('users')
  @RequirePermission('server:read')
  users() {
    return this.usersQ.run();
  }

  @ApiOperation({ summary: 'List Samba groups' })
  @Get('groups')
  @RequirePermission('server:read')
  groups() {
    return this.groupsQ.run();
  }

  @ApiOperation({ summary: 'List file activity on audited shares' })
  @Get('activity')
  @RequirePermission('server:read')
  activity(@Query(zod(activityQuery)) q: z.infer<typeof activityQuery>) {
    return this.activityQ.run(q.limit, q.share);
  }

  @ApiOperation({ summary: 'Get the latest lines of the Samba log' })
  @Get('logs')
  @RequirePermission('server:read')
  logs(@Query(zod(logsQuery)) q: z.infer<typeof logsQuery>) {
    return this.logsQ.run(q.tail);
  }

  @ApiOperation({ summary: 'Get the server-wide Samba settings' })
  @Get('settings')
  @RequirePermission('server:read')
  settings() {
    return this.settingsQ.run();
  }

  /** The whole smb.conf: owner only. */
  @ApiOperation({ summary: 'Export smb.conf' })
  @Get('config')
  @RequirePermission('server:manage')
  exportConfig() {
    return this.exportQ.run();
  }

  // ── Changes ──
  @ApiOperation({ summary: 'Install Samba' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.installCmd.execute();
  }

  @ApiOperation({ summary: 'Start, stop or restart Samba' })
  @Post('service')
  @HttpCode(200)
  @RequirePermission('server:manage')
  service(@Body(zod(smbServiceSchema)) body: z.infer<typeof smbServiceSchema>) {
    return this.serviceCmd.execute(body);
  }

  @ApiOperation({ summary: 'Create a share (the folder is made when missing)' })
  @Post('shares')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  createShare(@Body(zod(smbShareSchema)) body: z.infer<typeof smbShareSchema>) {
    return this.createShareCmd.execute(body);
  }

  @ApiOperation({ summary: 'Update a share, or rename it' })
  @Post('shares/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  updateShare(@Body(zod(smbShareSchema)) body: z.infer<typeof smbShareSchema>) {
    return this.updateShareCmd.execute(body);
  }

  @ApiOperation({ summary: 'Enable or disable a share' })
  @Post('shares/enable')
  @HttpCode(200)
  @RequirePermission('server:manage')
  enableShare(@Body(zod(smbShareEnableSchema)) body: z.infer<typeof smbShareEnableSchema>) {
    return this.enableShareCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a share (its files stay)' })
  @Post('shares/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteShare(@Body(zod(smbShareNameSchema)) body: z.infer<typeof smbShareNameSchema>) {
    return this.deleteShareCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set a share folder\'s permissions to match the share' })
  @Post('shares/permissions')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  permissions(@Body(zod(smbShareNameSchema)) body: z.infer<typeof smbShareNameSchema>) {
    return this.permissionsCmd.execute(body);
  }

  @ApiOperation({ summary: 'Disconnect a client' })
  @Post('connections/disconnect')
  @HttpCode(200)
  @RequirePermission('server:manage')
  disconnect(@Body(zod(smbDisconnectSchema)) body: z.infer<typeof smbDisconnectSchema>) {
    return this.disconnectCmd.execute(body);
  }

  @ApiOperation({ summary: 'Create a Samba user' })
  @Post('users')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  createUser(@Body(zod(smbUserCreateSchema)) body: z.infer<typeof smbUserCreateSchema>) {
    return this.createUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Update a Samba user: password, enabled, groups' })
  @Post('users/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  updateUser(@Body(zod(smbUserUpdateSchema)) body: z.infer<typeof smbUserUpdateSchema>) {
    return this.updateUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a Samba user' })
  @Post('users/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteUser(@Body(zod(smbUserDeleteSchema)) body: z.infer<typeof smbUserDeleteSchema>) {
    return this.deleteUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Create a Samba group' })
  @Post('groups')
  @HttpCode(200)
  @RequirePermission('server:manage')
  createGroup(@Body(zod(smbGroupSchema)) body: z.infer<typeof smbGroupSchema>) {
    return this.createGroupCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set the members of a Samba group' })
  @Post('groups/members')
  @HttpCode(200)
  @RequirePermission('server:manage')
  members(@Body(zod(smbGroupSchema)) body: z.infer<typeof smbGroupSchema>) {
    return this.membersCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a Samba group' })
  @Post('groups/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteGroup(@Body(zod(smbGroupNameSchema)) body: z.infer<typeof smbGroupNameSchema>) {
    return this.deleteGroupCmd.execute(body);
  }

  @ApiOperation({ summary: 'Save the server-wide Samba settings' })
  @Post('settings')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  updateSettings(@Body(zod(smbSettingsSchema)) body: z.infer<typeof smbSettingsSchema>) {
    return this.settingsCmd.execute(body);
  }

  @ApiOperation({ summary: 'Import smb.conf (checked, rolled back when refused)' })
  @Post('config')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  importConfig(@Body(zod(smbConfigSchema)) body: z.infer<typeof smbConfigSchema>) {
    return this.importCmd.execute(body);
  }
}
