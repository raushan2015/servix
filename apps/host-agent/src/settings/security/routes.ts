// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { auditLog } from './audit-logs.js';
import { addFirewallRule, deleteFirewallRule, installFirewall, reloadFirewall, resetFirewall, setFirewallEnabled } from './firewall/index.js';
import { banIp, setFail2banDefaults, setJailEnabled, unbanEverywhere } from './jails.js';
import { setProfileMode, setSelinuxMode } from './mac.js';
import { securityOverview } from './overview.js';
import { installSecurityUpdates } from './security-updates.js';

/** My Server › Settings › Security (Fail2ban's sshd jail settings live with Remote Access). */
export function securityRoutes(): Routes {
  return {
    'GET /v1/security': () => securityOverview(),
    'GET /v1/security/audit-log': async ({ url }) => auditLog(url.searchParams.get('category')),
    'POST /v1/security/firewall/enabled': ({ body }) => setFirewallEnabled(body),
    'POST /v1/security/firewall/rules': ({ body }) => addFirewallRule(body),
    'POST /v1/security/firewall/rules/delete': ({ body }) => deleteFirewallRule(body.id),
    'POST /v1/security/firewall/reload': () => reloadFirewall(),
    'POST /v1/security/firewall/reset': () => resetFirewall(),
    'POST /v1/security/firewall/install': () => installFirewall(),
    'POST /v1/security/jails': ({ body }) => setJailEnabled(body),
    'POST /v1/security/fail2ban/defaults': ({ body }) => setFail2banDefaults(body),
    'POST /v1/security/fail2ban/ban': ({ body }) => banIp(body),
    'POST /v1/security/fail2ban/unban': ({ body }) => unbanEverywhere(body.ip),
    'POST /v1/security/apparmor/profile': ({ body }) => setProfileMode(body),
    'POST /v1/security/selinux': ({ body }) => setSelinuxMode(body),
    'POST /v1/security/updates/install': () => installSecurityUpdates(),
  };
}
