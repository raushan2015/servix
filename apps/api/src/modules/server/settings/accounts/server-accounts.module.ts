// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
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
import { ServerAccountsController } from './server-accounts.controller.js';

@Module({ controllers: [ServerAccountsController], providers: [AddGroupMemberCommand, ChangeUserPasswordCommand, CreateGroupCommand, CreateUserCommand, DeleteGroupCommand, DeleteUserCommand, InstallSudoCommand, LockUserCommand, RemoveGroupMemberCommand, SetLoginPolicyCommand, SetSudoSettingsCommand, UpdateUserCommand, AccountsOverviewQuery] })
export class ServerAccountsModule {}
