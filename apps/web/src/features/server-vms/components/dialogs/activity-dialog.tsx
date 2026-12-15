// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Dialog } from '@/components/form/dialog';
import { useVmActivity } from '../../api/queries';
import { ActivityList } from '../bottom/recent-activity-card';
import { t } from '@/lib/i18n';

/** Recent Activity › View All. */
export function ActivityDialog({ now, onClose }: { now: number; onClose: () => void }) {
  const { data = [] } = useVmActivity(50);
  return (
    <Dialog
      title={t('VM Activity')}
      subtitle={t("From libvirt's per-VM logs and snapshots. Changes made here are also in Settings › Audit Log.")}
      onClose={onClose}
    >
      <div className="max-h-[26rem] overflow-y-auto">
        <ActivityList items={data} now={now} />
      </div>
    </Dialog>
  );
}
