// Author: RAUSHAN KUMAR CHAUDHARY
import type { RemoteAccessOverview } from '@servix/types';
import { fail2banStatus } from '../security/fail2ban.js';
import { connectionInfo } from './connection.js';
import { effectiveConfig } from './effective.js';
import { failedLogins24h } from './failed-logins.js';
import { ipRules } from './ip-rules.js';
import { listKeys } from './keys.js';
import { listSessions } from './sessions.js';
import { sftpSettings } from './sftp.js';
import { sshStatus } from './status.js';
import { sshUsers } from './users.js';

export async function remoteAccessOverview(): Promise<RemoteAccessOverview> {
  const status = await sshStatus();
  const [config, keys, sessions, users, sftp, rules, failed24h, fail2ban] = await Promise.all([status.installed ? effectiveConfig() : null, listKeys(), listSessions(), sshUsers(), sftpSettings(), ipRules(), failedLogins24h(), fail2banStatus()]);
  return { status, config, keys, sessions, users, sftp, allowed: rules.allowed, blocked: rules.blocked, failed24h, fail2ban, connection: await connectionInfo(users) };
}
