// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { SnapshotSchedule } from '@servix/types';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge, StatusDot } from '@/features/server/settings/components/status-dot';
import { useDeleteSnapshotSchedule } from '../api/actions/use-delete-snapshot-schedule';
import { useRunSnapshotSchedule } from '../api/actions/use-run-snapshot-schedule';
import { useSetSnapshotScheduleActive } from '../api/actions/use-set-snapshot-schedule-active';
import { useSnapshotSchedules } from '../api/queries';
import { poolDate, reportTo } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { SnapshotScheduleForm } from './snapshot-schedule-form';
import { t } from '@/lib/i18n';

const KIND = { zfs: { label: 'ZFS', tone: 'blue' }, btrfs: { get label() { return t('Btrfs'); }, tone: 'purple' }, lvm: { label: 'LVM', tone: 'gray' } } as const;
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const when = (s: SnapshotSchedule) => (s.schedule === 'hourly' ? `Every hour at :${s.time.slice(3)}` : s.schedule === 'daily' ? `Every day at ${s.time}` : s.schedule === 'weekly' ? `Every ${DAYS[s.weekday]} at ${s.time}` : `On the 1st of each month at ${s.time}`);

/** Scheduled snapshots: ZFS datasets, Btrfs subvolumes and LVM volumes snapshotted by the clock, old ones tidied away. */
export function SnapshotSchedulesPanel() {
  const fb = useFeedback();
  const list = useSnapshotSchedules(true);
  const run = useRunSnapshotSchedule();
  const del = useDeleteSnapshotSchedule();
  const active = useSetSnapshotScheduleActive();
  const [form, setForm] = useState<{ edit?: SnapshotSchedule } | null>(null);
  const d = list.data;

  return (
    <div className="flex flex-col gap-[0.7rem]">
      <div className="flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.76rem] text-ink-2">{t('A snapshot keeps a dataset, subvolume or volume as it is at that moment, so a deleted or overwritten file can be brought back. Snapshots live on the same drives: they are not a backup against a failed drive.')}</p>
        {d && !form && (
          <Btn variant="primary" disabled={!d.targets.length} title={d.targets.length ? undefined : t('Nothing to snapshot: create a ZFS pool, a Btrfs volume or an LVM volume first')} onClick={() => setForm({})}>
            {t('New schedule')}
          </Btn>
        )}
      </div>
      {list.isLoading && <p className="text-[0.8rem] text-ink-2">{t('Reading the snapshot schedules…')}</p>}
      {list.error && <p className="text-[0.8rem] text-red">{(list.error as Error).message}</p>}
      {d && form && <SnapshotScheduleForm key={form.edit?.id ?? 'new'} targets={d.targets} initial={form.edit} onDone={() => setForm(null)} onCancel={() => setForm(null)} />}
      {d && d.schedules.length === 0 && !form && (
        <p className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem] text-[0.8rem] text-ink-2">
          {d.targets.length ? t('No snapshot is taken on a schedule yet. Add one with “New schedule”.') : t('This server has nothing that can be snapshotted yet: create a ZFS pool, a Btrfs volume or an LVM volume in the other tabs first.')}
        </p>
      )}
      {d && d.schedules.length > 0 && (
        <div className="rounded-[0.4rem] border border-line">
          {d.schedules.map((s) => (
            <div key={s.id} className="flex items-center gap-[0.7rem] border-b border-white/5 px-[0.7rem] py-[0.5rem] text-[0.78rem] last:border-0">
              <Badge tone={KIND[s.kind].tone}>{KIND[s.kind].label}</Badge>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-white" title={s.label}>
                  {s.label}
                  {s.recursive ? ' (and below)' : ''}
                </span>
                <span className="block truncate text-[0.72rem] text-ink-2" title={s.lastMessage || undefined}>
                  {when(s)} {t('· keeps')} {s.keep}
                  {s.count === null ? t(' · not on this server now') : t(' · {count} kept now', { count: s.count })}
                  {s.lastRunAt ? t(' · last {v1}', { v1: poolDate(s.lastRunAt) }) : ''}
                  {s.lastStatus === 'Failed' ? ` — ${s.lastMessage}` : ''}
                </span>
              </span>
              <StatusDot tone={s.count === null ? 'amber' : s.lastStatus === 'Failed' ? 'red' : !s.active ? 'gray' : 'green'} className="w-[5.5rem] text-[0.74rem]">
                {s.count === null ? t('Missing') : s.lastStatus === 'Failed' ? t('Failed') : !s.active ? t('Paused') : t('On')}
              </StatusDot>
              <Toggle label={t('Schedule of {label}', { label: s.label })} checked={s.active} disabled={active.isPending} onChange={(on) => void active.mutateAsync({ id: s.id, label: s.label, active: on }).catch(reportTo(fb.setError, t('The schedule could not be changed')))} />
              <span className="inline-flex gap-[0.4rem]">
                <Btn size="xs" disabled={run.isPending || s.count === null} onClick={() => run.mutateAsync({ id: s.id, label: s.label }).then((r) => fb.setNotice(`${s.label}: ${r.message}`)).catch(reportTo(fb.setError, t('The snapshot could not be taken')))}>
                  {run.isPending && run.variables?.id === s.id ? t('Taking…') : t('Snapshot now')}
                </Btn>
                <Btn size="xs" onClick={() => setForm({ edit: s })}>
                  {t('Change')}
                </Btn>
                <Btn size="xs" variant="danger" disabled={del.isPending} title={t('The snapshots it took stay until they are deleted in their own tab')} onClick={() => del.mutateAsync({ id: s.id, label: s.label }).then(() => fb.setNotice(t('The schedule of {label} was deleted. Its snapshots are kept.', { label: s.label }))).catch(reportTo(fb.setError, t('The schedule could not be deleted')))}>
                  {t('Delete')}
                </Btn>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
