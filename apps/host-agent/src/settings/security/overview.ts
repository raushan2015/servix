// Author: RAUSHAN KUMAR CHAUDHARY
import type { SecurityOverview } from '@servix/types';
import { loginPolicy } from '../accounts/policy.js';
import { pendingChange } from '../network/pending.js';
import { effectiveConfig } from '../ssh/effective.js';
import { failedLogins24h } from '../ssh/failed-logins.js';
import { recentBans } from './audit-logs.js';
import { securityChecks } from './audit.js';
import { firewallStatus } from './firewall/index.js';
import { fail2banOverview } from './jails.js';
import { macStatus } from './mac.js';
import { listeningPorts } from './ports.js';
import { securityUpdates } from './security-updates.js';

export async function securityOverview(): Promise<SecurityOverview> {
  const [firewall, fail2ban, mac, ports, updates, failed24h, bans, ssh, policy, pending] = await Promise.all([firewallStatus(), fail2banOverview(), macStatus(), listeningPorts(), securityUpdates(), failedLogins24h(), recentBans(), effectiveConfig(), loginPolicy(), pendingChange()]);
  return { firewall, fail2ban, mac, ports, checks: securityChecks({ firewall, fail2ban, mac, ssh, policy, ports, updates: updates.count }), securityUpdates: updates, failed24h, bans, ssh, policy, pending };
}
