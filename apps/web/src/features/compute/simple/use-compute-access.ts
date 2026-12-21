// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectScope } from '@servix/types';
import { useMe } from '@/features/profile/api/queries';
import { useServerApi } from '@/lib/use-server-api';

export function useComputeAccess() {
  const { can, isRemote } = useServerApi();
  const me = useMe().data;
  const allowed = (scope: ConnectScope) => !!me?.permissions.some(p => p === scope) && can(scope);
  return { allowed, me, builds: !isRemote && me?.role === 'owner' && me.permissions.includes('server:manage') };
}
