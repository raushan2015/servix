// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostDisk } from '@servix/types';
import { Database } from 'lucide-react';
import { Card } from './card';
import { DiskCard } from './disk-card';
import { t } from '@/lib/i18n';

/** Up to three disks side by side; more scroll horizontally. */
export function StorageDevices({ disks }: { disks: HostDisk[] }) {
  return (
    <Card icon={Database} title={t('Storage Devices')} href="/server/files">
      <div className="scrollbar-thin mt-[0.55rem] grid min-h-0 flex-1 auto-cols-[minmax(0,calc((100%-1.2rem)/3))] grid-flow-col gap-[0.6rem] overflow-x-auto pb-[0.6rem] max-lg:auto-cols-[minmax(15rem,1fr)]">
        {disks.map((d, i) => (
          <DiskCard key={d.name} disk={d} index={i} total={disks.length} />
        ))}
        {disks.length < 3 && (
          <div className="flex items-center justify-center rounded-[0.5rem] border border-dashed border-line px-[1rem] text-center text-[0.76rem] text-muted max-lg:hidden" style={{ gridColumn: `span ${3 - disks.length}` }}>
            {disks.length ? t('No other drives detected on this server ({length} physical disk{v2}).', { length: disks.length, v2: disks.length > 1 ? 's' : '' }) : t('No drives detected.')}
          </div>
        )}
      </div>
    </Card>
  );
}
