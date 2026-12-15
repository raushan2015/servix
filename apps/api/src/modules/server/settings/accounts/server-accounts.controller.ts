// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { createGroupSchema, createUserSchema, deleteUserSchema, groupMemberSchema, groupNameSchema, loginPolicySchema, sudoSettingsSchema, updateUserSchema, userLockSchema, userPasswordSchema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { AddGroupMemberCommand } from './commands/add-group-member.command.js';
import { ChangeUserPasswordCommand } from './commands/change-user-password.command.js';
import { CreateGroupCommand } from './commands/create-group.command.js';
import { CreateUserCommand } from './commands/create-user.command.js';
import { DeleteGroupCommand } from './commands/delete-group.command.js';
import { DeleteUserCommand } from './commands/delete-user.command.js';
import { InstallSudoCommand } from './commands/install-sudo.command.js';
import { LockUserCommand } from './commands/lock-user.command.js';
import { RemoveGroupMemberCommand } from './commands/remove-group-member.command.js';
import { SetLoginPolicyCommand } from './commands/set-login-policy.command.js';
import { SetSudoSettingsCommand } from './commands/set-sudo-settings.command.js';
import { UpdateUserCommand } from './commands/update-user.command.js';
import { AccountsOverviewQuery } from './queries/accounts-overview.query.js';

/**
 * My Server › Settings › Users & Groups. Reads: server:read (no password
 * hashes ever leave the host). Every change to accounts, groups, sudo or the
 * login policy: server:manage + step-up.
 */
@ApiTags('Server Settings › Users & Groups')
@Controller('server/accounts')
export class ServerAccountsController {
  constructor(
    private readonly addGroupMemberCmd: AddGroupMemberCommand,
    private readonly changeUserPasswordCmd: ChangeUserPasswordCommand,
    private readonly createGroupCmd: CreateGroupCommand,
    private readonly createUserCmd: CreateUserCommand,
    private readonly deleteGroupCmd: DeleteGroupCommand,
    private readonly deleteUserCmd: DeleteUserCommand,
    private readonly installSudoCmd: InstallSudoCommand,
    private readonly lockUserCmd: LockUserCommand,
    private readonly removeGroupMemberCmd: RemoveGroupMemberCommand,
    private readonly setLoginPolicyCmd: SetLoginPolicyCommand,
    private readonly setSudoSettingsCmd: SetSudoSettingsCommand,
    private readonly updateUserCmd: UpdateUserCommand,
    private readonly accountsOverviewQ: AccountsOverviewQuery,
  ) {}

  @ApiOperation({ summary: 'Get users, groups, sessions, sudo and login policy' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.accountsOverviewQ.run();
  }

  @ApiOperation({ summary: 'Create a user' })
  @Post('users')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  createUser(@Body(zod(createUserSchema)) body: z.infer<typeof createUserSchema>) {
    return this.createUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Update a user: full name, shell, groups, sudo' })
  @Post('users/update')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  updateUser(@Body(zod(updateUserSchema)) body: z.infer<typeof updateUserSchema>) {
    return this.updateUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set a user\'s password' })
  @Post('users/password')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  password(@Body(zod(userPasswordSchema)) body: z.infer<typeof userPasswordSchema>) {
    return this.changeUserPasswordCmd.execute(body);
  }

  @ApiOperation({ summary: 'Lock or unlock a user' })
  @Post('users/lock')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  lock(@Body(zod(userLockSchema)) body: z.infer<typeof userLockSchema>) {
    return this.lockUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a user' })
  @Post('users/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteUser(@Body(zod(deleteUserSchema)) body: z.infer<typeof deleteUserSchema>) {
    return this.deleteUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Create a group' })
  @Post('groups')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  createGroup(@Body(zod(createGroupSchema)) body: z.infer<typeof createGroupSchema>) {
    return this.createGroupCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a group' })
  @Post('groups/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteGroup(@Body(zod(groupNameSchema)) body: z.infer<typeof groupNameSchema>) {
    return this.deleteGroupCmd.execute(body);
  }

  @ApiOperation({ summary: 'Add a user to a group' })
  @Post('groups/members')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addMember(@Body(zod(groupMemberSchema)) body: z.infer<typeof groupMemberSchema>) {
    return this.addGroupMemberCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove a user from a group' })
  @Post('groups/members/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeMember(@Body(zod(groupMemberSchema)) body: z.infer<typeof groupMemberSchema>) {
    return this.removeGroupMemberCmd.execute(body);
  }

  @ApiOperation({ summary: 'Save the sudo settings' })
  @Post('sudo')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  sudo(@Body(zod(sudoSettingsSchema)) body: z.infer<typeof sudoSettingsSchema>) {
    return this.setSudoSettingsCmd.execute(body);
  }

  @ApiOperation({ summary: 'Install sudo' })
  @Post('sudo/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  installSudo() {
    return this.installSudoCmd.execute();
  }

  @ApiOperation({ summary: 'Save the password and login policy' })
  @Post('policy')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  policy(@Body(zod(loginPolicySchema)) body: z.infer<typeof loginPolicySchema>) {
    return this.setLoginPolicyCmd.execute(body);
  }
}
