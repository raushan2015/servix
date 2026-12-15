// Author: RAUSHAN KUMAR CHAUDHARY
import type { Routes } from '../../http.js';
import { fail2banReport, fail2banStatus, installFail2ban, setFail2ban, unban } from '../security/fail2ban.js';
import { connectionInfo, testConnection } from './connection.js';
import { configError } from './effective.js';
import { addIpRule, removeIpRule } from './ip-rules.js';
import { addKey, removeKey } from './keys.js';
import { remoteAccessOverview } from './overview.js';
import { terminateSession } from './sessions.js';
import { resetSshdConfig, setSshSettings } from './settings.js';
import { installSsh, sshServiceAction } from './service.js';
import { setSftp, setSftpUser } from './sftp.js';
import { setUserAccess, sshUsers } from './users.js';

/** My Server › Settings › Remote Access (+ Fail2ban, shared with Security). */
export function sshRoutes(): Routes {
  return {
    'GET /v1/ssh': () => remoteAccessOverview(),
    'GET /v1/ssh/check': async () => ({ error: await configError() }),
    'POST /v1/ssh/service': ({ body }) => sshServiceAction(body.action),
    'POST /v1/ssh/install': () => installSsh(),
    'POST /v1/ssh/settings': ({ body }) => setSshSettings(body),
    'POST /v1/ssh/reset': () => resetSshdConfig(),
    'POST /v1/ssh/keys': ({ body }) => addKey(body),
    'POST /v1/ssh/keys/remove': ({ body }) => removeKey(body),
    'POST /v1/ssh/sessions/terminate': ({ body }) => terminateSession(body.pid),
    'POST /v1/ssh/users/access': ({ body }) => setUserAccess(body),
    'POST /v1/ssh/sftp': ({ body }) => setSftp(body),
    'POST /v1/ssh/sftp/user': ({ body }) => setSftpUser(body),
    'POST /v1/ssh/ip-rules': ({ body }) => addIpRule(body),
    'POST /v1/ssh/ip-rules/remove': ({ body }) => removeIpRule(body),
    'POST /v1/ssh/test': async () => {
      const c = await connectionInfo(await sshUsers());
      return testConnection(c.ip, c.port);
    },
    'GET /v1/fail2ban': () => fail2banStatus(),
    'GET /v1/fail2ban/report': () => fail2banReport(),
    'POST /v1/fail2ban': ({ body }) => setFail2ban(body),
    'POST /v1/fail2ban/unban': ({ body }) => unban(body.ip),
    'POST /v1/fail2ban/install': () => installFail2ban(),
  };
}
