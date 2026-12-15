// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
import { AddSshIpRuleCommand } from './commands/add-ssh-ip-rule.command.js';
import { AddSshKeyCommand } from './commands/add-ssh-key.command.js';
import { InstallFail2banCommand } from './commands/install-fail2ban.command.js';
import { InstallSshCommand } from './commands/install-ssh.command.js';
import { RemoveSshIpRuleCommand } from './commands/remove-ssh-ip-rule.command.js';
import { RemoveSshKeyCommand } from './commands/remove-ssh-key.command.js';
import { ResetSshConfigCommand } from './commands/reset-ssh-config.command.js';
import { SetFail2banCommand } from './commands/set-fail2ban.command.js';
import { SetSftpUserCommand } from './commands/set-sftp-user.command.js';
import { SetSftpCommand } from './commands/set-sftp.command.js';
import { SetSshSettingsCommand } from './commands/set-ssh-settings.command.js';
import { SetSshUserAccessCommand } from './commands/set-ssh-user-access.command.js';
import { SshServiceCommand } from './commands/ssh-service.command.js';
import { TerminateSshSessionCommand } from './commands/terminate-ssh-session.command.js';
import { TestSshConnectionCommand } from './commands/test-ssh-connection.command.js';
import { UnbanIpCommand } from './commands/unban-ip.command.js';
import { Fail2banReportQuery } from './queries/fail2ban-report.query.js';
import { RemoteAccessOverviewQuery } from './queries/remote-access-overview.query.js';
import { ServerRemoteAccessController } from './server-remote-access.controller.js';

@Module({ controllers: [ServerRemoteAccessController], providers: [AddSshIpRuleCommand, AddSshKeyCommand, InstallFail2banCommand, InstallSshCommand, RemoveSshIpRuleCommand, RemoveSshKeyCommand, ResetSshConfigCommand, SetFail2banCommand, SetSftpUserCommand, SetSftpCommand, SetSshSettingsCommand, SetSshUserAccessCommand, SshServiceCommand, TerminateSshSessionCommand, TestSshConnectionCommand, UnbanIpCommand, Fail2banReportQuery, RemoteAccessOverviewQuery] })
export class ServerRemoteAccessModule {}
