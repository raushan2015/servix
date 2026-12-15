// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { fail2banSchema, sftpSettingsSchema, sftpUserSchema, sshIpRuleRemoveSchema, sshIpRuleSchema, sshKeyRemoveSchema, sshKeySchema, sshServiceSchema, sshSessionSchema, sshSettingsSchema, sshUserAccessSchema, unbanSchema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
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

/**
 * My Server › Settings › Remote Access. Reads: server:read. Changes: server:manage;
 * anything that changes who can log in (settings, keys, users, SFTP, IP rules,
 * Fail2ban) or ends a session also needs step-up.
 */
@ApiTags('Server Settings › Remote Access')
@Controller('server/remote-access')
export class ServerRemoteAccessController {
  constructor(
    private readonly addSshIpRuleCmd: AddSshIpRuleCommand,
    private readonly addSshKeyCmd: AddSshKeyCommand,
    private readonly installFail2banCmd: InstallFail2banCommand,
    private readonly installSshCmd: InstallSshCommand,
    private readonly removeSshIpRuleCmd: RemoveSshIpRuleCommand,
    private readonly removeSshKeyCmd: RemoveSshKeyCommand,
    private readonly resetSshConfigCmd: ResetSshConfigCommand,
    private readonly setFail2banCmd: SetFail2banCommand,
    private readonly setSftpUserCmd: SetSftpUserCommand,
    private readonly setSftpCmd: SetSftpCommand,
    private readonly setSshSettingsCmd: SetSshSettingsCommand,
    private readonly setSshUserAccessCmd: SetSshUserAccessCommand,
    private readonly sshServiceCmd: SshServiceCommand,
    private readonly terminateSshSessionCmd: TerminateSshSessionCommand,
    private readonly testSshConnectionCmd: TestSshConnectionCommand,
    private readonly unbanIpCmd: UnbanIpCommand,
    private readonly fail2banReportQ: Fail2banReportQuery,
    private readonly remoteAccessOverviewQ: RemoteAccessOverviewQuery,
  ) {}

  @ApiOperation({ summary: 'Get the SSH overview: service, settings, keys, sessions, rules' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.remoteAccessOverviewQ.run();
  }

  @ApiOperation({ summary: 'Get the Fail2ban report for SSH' })
  @Get('fail2ban/report')
  @RequirePermission('server:read')
  fail2banReport() {
    return this.fail2banReportQ.run();
  }

  @ApiOperation({ summary: 'Start, stop, restart, enable or disable the SSH server' })
  @Post('service')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  service(@Body(zod(sshServiceSchema)) body: z.infer<typeof sshServiceSchema>) {
    return this.sshServiceCmd.execute(body);
  }

  @ApiOperation({ summary: 'Install the OpenSSH server' })
  @Post('install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  install() {
    return this.installSshCmd.execute();
  }

  @ApiOperation({ summary: 'Save the SSH settings' })
  @Post('settings')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  settings(@Body(zod(sshSettingsSchema)) body: z.infer<typeof sshSettingsSchema>) {
    return this.setSshSettingsCmd.execute(body);
  }

  @ApiOperation({ summary: 'Restore sshd_config from before Servix' })
  @Post('reset')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  reset() {
    return this.resetSshConfigCmd.execute();
  }

  @ApiOperation({ summary: 'Add an authorized SSH key' })
  @Post('keys')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addKey(@Body(zod(sshKeySchema)) body: z.infer<typeof sshKeySchema>) {
    return this.addSshKeyCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove an authorized SSH key' })
  @Post('keys/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeKey(@Body(zod(sshKeyRemoveSchema)) body: z.infer<typeof sshKeyRemoveSchema>) {
    return this.removeSshKeyCmd.execute(body);
  }

  @ApiOperation({ summary: 'End an SSH session' })
  @Post('sessions/terminate')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  terminate(@Body(zod(sshSessionSchema)) body: z.infer<typeof sshSessionSchema>) {
    return this.terminateSshSessionCmd.execute(body);
  }

  @ApiOperation({ summary: 'Allow or deny a user\'s SSH logins' })
  @Post('users/access')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  userAccess(@Body(zod(sshUserAccessSchema)) body: z.infer<typeof sshUserAccessSchema>) {
    return this.setSshUserAccessCmd.execute(body);
  }

  @ApiOperation({ summary: 'Save the SFTP settings' })
  @Post('sftp')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  sftp(@Body(zod(sftpSettingsSchema)) body: z.infer<typeof sftpSettingsSchema>) {
    return this.setSftpCmd.execute(body);
  }

  @ApiOperation({ summary: 'Make a user SFTP-only, or not' })
  @Post('sftp/user')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  sftpUser(@Body(zod(sftpUserSchema)) body: z.infer<typeof sftpUserSchema>) {
    return this.setSftpUserCmd.execute(body);
  }

  @ApiOperation({ summary: 'Allow or block an address for SSH' })
  @Post('ip-rules')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addIpRule(@Body(zod(sshIpRuleSchema)) body: z.infer<typeof sshIpRuleSchema>) {
    return this.addSshIpRuleCmd.execute(body);
  }

  @ApiOperation({ summary: 'Remove an SSH address rule' })
  @Post('ip-rules/remove')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  removeIpRule(@Body(zod(sshIpRuleRemoveSchema)) body: z.infer<typeof sshIpRuleRemoveSchema>) {
    return this.removeSshIpRuleCmd.execute(body);
  }

  @ApiOperation({ summary: 'Test the SSH port' })
  @Post('test')
  @HttpCode(200)
  @RequirePermission('server:read')
  test() {
    return this.testSshConnectionCmd.execute();
  }

  @ApiOperation({ summary: 'Save the Fail2ban settings for SSH' })
  @Post('fail2ban')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  fail2ban(@Body(zod(fail2banSchema)) body: z.infer<typeof fail2banSchema>) {
    return this.setFail2banCmd.execute(body);
  }

  @ApiOperation({ summary: 'Lift an SSH ban' })
  @Post('fail2ban/unban')
  @HttpCode(200)
  @RequirePermission('server:manage')
  unban(@Body(zod(unbanSchema)) body: z.infer<typeof unbanSchema>) {
    return this.unbanIpCmd.execute(body);
  }

  @ApiOperation({ summary: 'Install Fail2ban' })
  @Post('fail2ban/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  installFail2ban() {
    return this.installFail2banCmd.execute();
  }
}
