// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Dialog } from '@/components/form/dialog';
import { useSystemEvents } from '../../api/queries';
import { t } from '@/lib/i18n';

const TONE: Record<string, string> = { success: 'bg-green', info: 'bg-brand', warning: 'bg-amber', critical: 'bg-red' };

/** "View All" — the last 50 system events. */
export function SystemEventsDialog({ onClose }: { onClose: () => void }) {
  const events = useSystemEvents(50);
  const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  return (
    <Dialog title={t('System Activity')} subtitle={t('Deploys, backups, alerts and health checks')} width="40rem" onClose={onClose}>
      <ol className="divide-y divide-line">
        {events.data?.map((e) => (
          <li key={e.id} className="grid grid-cols-[7.5rem_0.8rem_minmax(0,1fr)] items-start gap-x-[0.6rem] py-[0.55rem] text-[0.82rem]">
            <span className="text-ink-2">{fmt.format(new Date(e.createdAt))}</span>
            <span className={`mt-[0.35rem] h-[0.55rem] w-[0.55rem] rounded-full ${TONE[e.severity] ?? 'bg-muted'}`} />
            <span>
              <span className="block text-ink">{e.title}</span>
              {e.detail && <span className="block text-[0.74rem] text-ink-2">{e.detail}</span>}
            </span>
          </li>
        ))}
        {events.data?.length === 0 && <li className="py-[1rem] text-ink-2">{t('No system events yet.')}</li>}
      </ol>
    </Dialog>
  );
}
