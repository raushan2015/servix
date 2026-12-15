// Author: RAUSHAN KUMAR CHAUDHARY
import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { apparmorModeSchema, auditLogQuery, banSchema, fail2banDefaultsSchema, firewallEnabledSchema, firewallRuleIdSchema, firewallRuleSchema, ipOnlySchema, jailToggleSchema, selinuxModeSchema } from '@servix/validation';
import type { z } from 'zod';
import { RequireStepUp } from '../../../../core/auth/step-up.js';
import { zod } from '../../../../core/http/zod-validation.pipe.js';
import { RequirePermission } from '../../../../core/rbac/rbac.js';
import { AddFirewallRuleCommand } from './commands/add-firewall-rule.command.js';
import { BanIpCommand } from './commands/ban-ip.command.js';
import { DeleteFirewallRuleCommand } from './commands/delete-firewall-rule.command.js';
import { InstallFirewallCommand } from './commands/install-firewall.command.js';
import { InstallSecurityUpdatesCommand } from './commands/install-security-updates.command.js';
import { ReloadFirewallCommand } from './commands/reload-firewall.command.js';
import { ResetFirewallCommand } from './commands/reset-firewall.command.js';
import { SetApparmorProfileCommand } from './commands/set-apparmor-profile.command.js';
import { SetFail2banDefaultsCommand } from './commands/set-fail2ban-defaults.command.js';
import { SetFirewallEnabledCommand } from './commands/set-firewall-enabled.command.js';
import { SetJailCommand } from './commands/set-jail.command.js';
import { SetSelinuxModeCommand } from './commands/set-selinux-mode.command.js';
import { UnbanEverywhereCommand } from './commands/unban-everywhere.command.js';
import { AuditLogQuery } from './queries/audit-log.query.js';
import { SecurityOverviewQuery } from './queries/security-overview.query.js';

/**
 * My Server › Settings › Security. Reads: server:read. Changes: server:manage;
 * firewall, jails, bans, AppArmor/SELinux and installs also need step-up.
 * Firewall changes that could cut the server off are rolled back unless the
 * page confirms them (POST /server/network/confirm).
 */
@ApiTags('Server Settings › Security')
@Controller('server/security')
export class ServerSecurityController {
  constructor(
    private readonly addFirewallRuleCmd: AddFirewallRuleCommand,
    private readonly banIpCmd: BanIpCommand,
    private readonly deleteFirewallRuleCmd: DeleteFirewallRuleCommand,
    private readonly installFirewallCmd: InstallFirewallCommand,
    private readonly installSecurityUpdatesCmd: InstallSecurityUpdatesCommand,
    private readonly reloadFirewallCmd: ReloadFirewallCommand,
    private readonly resetFirewallCmd: ResetFirewallCommand,
    private readonly setApparmorProfileCmd: SetApparmorProfileCommand,
    private readonly setFail2banDefaultsCmd: SetFail2banDefaultsCommand,
    private readonly setFirewallEnabledCmd: SetFirewallEnabledCommand,
    private readonly setJailCmd: SetJailCommand,
    private readonly setSelinuxModeCmd: SetSelinuxModeCommand,
    private readonly unbanEverywhereCmd: UnbanEverywhereCommand,
    private readonly auditLogQ: AuditLogQuery,
    private readonly securityOverviewQ: SecurityOverviewQuery,
  ) {}

  @ApiOperation({ summary: 'Get the security overview: firewall, Fail2ban, MAC, ports, updates' })
  @Get()
  @RequirePermission('server:read')
  overview() {
    return this.securityOverviewQ.run();
  }

  @ApiOperation({ summary: 'Get recent security log lines' })
  @Get('audit-log')
  @RequirePermission('server:read')
  auditLog(@Query(zod(auditLogQuery)) q: z.infer<typeof auditLogQuery>) {
    return this.auditLogQ.run(q.category);
  }

  @ApiOperation({ summary: 'Turn the firewall on or off (rolled back unless confirmed)' })
  @Post('firewall/enabled')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  firewallEnabled(@Body(zod(firewallEnabledSchema)) body: z.infer<typeof firewallEnabledSchema>) {
    return this.setFirewallEnabledCmd.execute(body);
  }

  @ApiOperation({ summary: 'Add a firewall rule (rolled back unless confirmed)' })
  @Post('firewall/rules')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  addRule(@Body(zod(firewallRuleSchema)) body: z.infer<typeof firewallRuleSchema>) {
    return this.addFirewallRuleCmd.execute(body);
  }

  @ApiOperation({ summary: 'Delete a firewall rule (rolled back unless confirmed)' })
  @Post('firewall/rules/delete')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  deleteRule(@Body(zod(firewallRuleIdSchema)) body: z.infer<typeof firewallRuleIdSchema>) {
    return this.deleteFirewallRuleCmd.execute(body);
  }

  @ApiOperation({ summary: 'Reload the firewall' })
  @Post('firewall/reload')
  @HttpCode(200)
  @RequirePermission('server:manage')
  reload() {
    return this.reloadFirewallCmd.execute();
  }

  @ApiOperation({ summary: 'Reset the firewall (rolled back unless confirmed)' })
  @Post('firewall/reset')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  reset() {
    return this.resetFirewallCmd.execute();
  }

  @ApiOperation({ summary: 'Install a firewall (ufw or firewalld)' })
  @Post('firewall/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  installFirewall() {
    return this.installFirewallCmd.execute();
  }

  @ApiOperation({ summary: 'Turn a Fail2ban jail on or off' })
  @Post('jails')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  jail(@Body(zod(jailToggleSchema)) body: z.infer<typeof jailToggleSchema>) {
    return this.setJailCmd.execute(body);
  }

  @ApiOperation({ summary: 'Save the Fail2ban defaults' })
  @Post('fail2ban/defaults')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  fail2banDefaults(@Body(zod(fail2banDefaultsSchema)) body: z.infer<typeof fail2banDefaultsSchema>) {
    return this.setFail2banDefaultsCmd.execute(body);
  }

  @ApiOperation({ summary: 'Ban an address' })
  @Post('fail2ban/ban')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  ban(@Body(zod(banSchema)) body: z.infer<typeof banSchema>) {
    return this.banIpCmd.execute(body);
  }

  @ApiOperation({ summary: 'Lift a ban' })
  @Post('fail2ban/unban')
  @HttpCode(200)
  @RequirePermission('server:manage')
  unban(@Body(zod(ipOnlySchema)) body: z.infer<typeof ipOnlySchema>) {
    return this.unbanEverywhereCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set an AppArmor profile\'s mode' })
  @Post('apparmor/profile')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  apparmor(@Body(zod(apparmorModeSchema)) body: z.infer<typeof apparmorModeSchema>) {
    return this.setApparmorProfileCmd.execute(body);
  }

  @ApiOperation({ summary: 'Set SELinux to enforcing or permissive' })
  @Post('selinux')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  selinux(@Body(zod(selinuxModeSchema)) body: z.infer<typeof selinuxModeSchema>) {
    return this.setSelinuxModeCmd.execute(body);
  }

  @ApiOperation({ summary: 'Install security updates' })
  @Post('updates/install')
  @HttpCode(200)
  @RequirePermission('server:manage')
  @RequireStepUp()
  installUpdates() {
    return this.installSecurityUpdatesCmd.execute();
  }
}
