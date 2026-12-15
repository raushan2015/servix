// Author: RAUSHAN KUMAR CHAUDHARY
import { Module } from '@nestjs/common';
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
import { ServerSecurityController } from './server-security.controller.js';

@Module({ controllers: [ServerSecurityController], providers: [AddFirewallRuleCommand, BanIpCommand, DeleteFirewallRuleCommand, InstallFirewallCommand, InstallSecurityUpdatesCommand, ReloadFirewallCommand, ResetFirewallCommand, SetApparmorProfileCommand, SetFail2banDefaultsCommand, SetFirewallEnabledCommand, SetJailCommand, SetSelinuxModeCommand, UnbanEverywhereCommand, AuditLogQuery, SecurityOverviewQuery] })
export class ServerSecurityModule {}
