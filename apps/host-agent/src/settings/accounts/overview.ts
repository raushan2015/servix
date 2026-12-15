// Author: RAUSHAN KUMAR CHAUDHARY
import type { AccountsOverview } from '@servix/types';
import { listGroups } from './groups.js';
import { loginSessions } from './logins.js';
import { loginPolicy } from './policy.js';
import { sudoSettings } from './sudoers.js';
import { accountTools } from './tools.js';
import { listUsers, loginShells } from './users.js';

export async function accountsOverview(): Promise<AccountsOverview> {
  const [users, groups, sessions, sudo, policy, shells, tools] = await Promise.all([listUsers(), listGroups(), loginSessions(), sudoSettings(), loginPolicy(), loginShells(), accountTools()]);
  return { users, groups, sessions, sudo, policy, shells, tools };
}
