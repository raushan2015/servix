// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectScope } from '@servix/types';
import { useMe } from '@/features/profile/api/queries';
import { useCurrentServer } from '@/features/servers/server-context';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useComputeAccess() {
  const { serverId, isRemotePeer } = useCurrentServer();
  const { can } = useMobileServerApi(serverId);
  const me = useMe(serverId).data;
  const allowed = (scope: ConnectScope) => !!me?.permissions.some(p => p === scope) && can(scope);
  return { serverId, allowed, me, builds: !isRemotePeer && me?.role === 'owner' && me.permissions.includes('server:manage') };
}
