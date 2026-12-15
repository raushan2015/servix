// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Me } from '@servix/types';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import type { ShellData } from '@/components/shell/types';
import { AppTimeZone } from '@/components/shell/app-time-zone';
import { setAppTimeZone } from '@/lib/app-time-zone';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export default async function AppLayout({ children }: { children: ReactNode }) {
  // `me` goes into the query cache of both renders: components that read permissions
  // (canManage) then agree on the server and in the browser from the first paint.
  const sq = new ServerQueries();
  const me = await sq.fetch<Me>(qk.me, '/me');
  // Dates are printed in the user's profile time zone on both sides (see lib/app-time-zone).
  setAppTimeZone(me.user.timezone);
  const data: ShellData = {
    user: { name: me.user.name, email: me.user.email, image: me.user.image, title: me.user.title, role: me.role },
    serverAccess: me.permissions.includes('server:read'),
    serverManage: me.permissions.includes('server:manage'),
    areas: me.areas,
    settingsAccess: me.permissions.includes('settings:manage'),
  };
  return (
    <HydrationBoundary state={sq.state()}>
      <AppTimeZone tz={me.user.timezone}>
        <AppShell data={data}>{children}</AppShell>
      </AppTimeZone>
    </HydrationBoundary>
  );
}
