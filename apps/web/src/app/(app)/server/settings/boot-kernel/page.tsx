// Author: RAUSHAN KUMAR CHAUDHARY
import { HydrationBoundary } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { BootView } from '@/features/server/settings/boot/boot-view';
import { qk } from '@/lib/query-keys';
import { ServerQueries } from '@/lib/server-query';

export const metadata: Metadata = { title: 'Boot & Kernel' };

export default async function BootKernelPage() {
  const sq = new ServerQueries();
  await sq.prefetch([
    [qk.boot.summary, '/server/boot'],
    [qk.boot.kernel, '/server/boot/kernel'],
    [qk.boot.bootloader, '/server/boot/bootloader'],
    [qk.boot.order, '/server/boot/order'],
    [qk.boot.logs(400), '/server/boot/logs?lines=400'],
  ]);
  return (
    <HydrationBoundary state={sq.state()}>
      <BootView />
    </HydrationBoundary>
  );
}
