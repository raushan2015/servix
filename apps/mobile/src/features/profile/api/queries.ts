// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import { isAdministrator, type Area, type Permission, type Role } from '@servix/permissions';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useMe = (serverId: string, enabled = true) =>
  useQuery({
    queryKey: qk(serverId).me,
    queryFn: () => serverApi<Me>(serverId, '/me'),
    enabled: Boolean(serverId) && enabled,
  });

export function hasPermission(me: Me | undefined | null, permission: Permission): boolean {
  if (!me || !Array.isArray(me.permissions)) return false;
  return me.permissions.includes(permission);
}

export function hasAreaAccess(me: Me | undefined | null, area: Area): boolean {
  if (!me) return false;
  return isAdministrator(me.role as Role) || (Array.isArray(me.areas) && me.areas.includes(area));
}
