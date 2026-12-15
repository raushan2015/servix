// Author: RAUSHAN KUMAR CHAUDHARY
import type { Handler, Routes } from '../../http.js';
import { addMember, createGroup, deleteGroup, removeMember } from './groups.js';
import { accountsOverview } from './overview.js';
import { persistAccounts } from './persist.js';
import { setLoginPolicy } from './policy.js';
import { installSudo, setSudoSettings } from './sudo-settings.js';
import { changePassword, createUser, deleteUser, setLocked, updateUser } from './users.js';

/** Account changes are copied to Unraid's flash drive afterwards (no-op elsewhere). */
const persisted =
  (h: Handler): Handler =>
  async (ctx) => {
    const r = await h(ctx);
    await persistAccounts();
    return r;
  };

/** My Server › Settings › Users & Groups. */
export function accountRoutes(): Routes {
  return {
    'GET /v1/accounts': () => accountsOverview(),
    'POST /v1/accounts/users': persisted(({ body }) => createUser(body)),
    'POST /v1/accounts/users/update': persisted(({ body }) => updateUser(body)),
    'POST /v1/accounts/users/password': persisted(({ body }) => changePassword(body)),
    'POST /v1/accounts/users/lock': persisted(({ body }) => setLocked(body)),
    'POST /v1/accounts/users/delete': persisted(({ body }) => deleteUser(body)),
    'POST /v1/accounts/groups': persisted(({ body }) => createGroup(body)),
    'POST /v1/accounts/groups/delete': persisted(({ body }) => deleteGroup(body)),
    'POST /v1/accounts/groups/members': persisted(({ body }) => addMember(body)),
    'POST /v1/accounts/groups/members/remove': persisted(({ body }) => removeMember(body)),
    'POST /v1/accounts/sudo': ({ body }) => setSudoSettings(body),
    'POST /v1/accounts/sudo/install': () => installSudo(),
    'POST /v1/accounts/policy': ({ body }) => setLoginPolicy(body),
  };
}
