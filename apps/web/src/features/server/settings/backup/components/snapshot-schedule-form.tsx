// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useState } from 'react';
import type { SnapshotSchedule, SnapshotTarget } from '@servix/types';
import { Btn } from '@/features/server/settings/components/btn';
import { useSaveSnapshotSchedule } from '../api/actions/use-save-snapshot-schedule';
import { INPUT, reportTo, SELECT } from '../pool-format';
import { useFeedback } from '../../use-feedback';
import { t as tr, tk } from '@/lib/i18n';

const KIND = { zfs: 'ZFS', btrfs: 'Btrfs', lvm: 'LVM' } as const;
const DAYS = [tk('Sunday'), tk('Monday'), tk('Tuesday'), tk('Wednesday'), tk('Thursday'), tk('Friday'), tk('Saturday')];
/** How many are kept when nothing is typed: a day of hours, a month of days, two months of weeks, a year of months. */
const KEEP = { hourly: 24, daily: 30, weekly: 8, monthly: 12 } as const;
const key = (t: SnapshotTarget) => `${t.kind} ${t.target}`;

/** What to snapshot, how often, and how many to keep. `initial` changes an existing schedule (its target stays). */
export function SnapshotScheduleForm({ targets, initial, onDone, onCancel }: { targets: SnapshotTarget[]; initial?: SnapshotSchedule; onDone: () => void; onCancel: () => void }) {
  const fb = useFeedback();
  const save = useSaveSnapshotSchedule();
  const [picked, setPicked] = useState(initial ? key(initial) : targets[0] ? key(targets[0]) : '');
  const [schedule, setSchedule] = useState<SnapshotSchedule['schedule']>(initial?.schedule ?? 'daily');
  const [time, setTime] = useState(initial?.time ?? '00:00');
  const [weekday, setWeekday] = useState(initial?.weekday ?? 0);
  const [keep, setKeep] = useState(initial ? String(initial.keep) : '');
  const [recursive, setRecursive] = useState(initial?.recursive ?? false);
  const target = initial ?? targets.find((t) => key(t) === picked);
  const n = keep === '' ? KEEP[schedule] : Number(keep);
  const problem = !target ? 'Choose what to snapshot' : !Number.isInteger(n) || n < 1 || n > 1000 ? 'Keep 1 to 1000 snapshots' : null;

  return (
    <form
      className="rounded-[0.4rem] border border-line bg-ink/10 p-[0.8rem]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!target) return;
        save
          .mutateAsync({ ...(initial && { id: initial.id }), kind: target.kind, target: target.target, label: target.label, schedule, time, weekday, keep: n, recursive: target.kind === 'zfs' && recursive })
          .then(() => {
            fb.setNotice(tr('{label} is snapshotted {schedule}; the newest {n} are kept.', { label: target.label, schedule, n }));
            onDone();
          })
          .catch(reportTo(fb.setError, tr('The schedule could not be saved')));
      }}
    >
      <div className="flex flex-wrap items-center gap-[0.5rem]">
        <select data-autofocus aria-label={tr('What to snapshot')} value={picked} disabled={!!initial} onChange={(e) => setPicked(e.target.value)} className={`${SELECT} min-w-[14rem] flex-1 disabled:opacity-60`}>
          {initial && <option value={key(initial)}>{`${KIND[initial.kind]} · ${initial.label}`}</option>}
          {!initial &&
            targets.map((t) => (
              <option key={key(t)} value={key(t)}>
                {KIND[t.kind]} · {t.label}
              </option>
            ))}
        </select>
        <select aria-label={tr('How often')} value={schedule} onChange={(e) => setSchedule(e.target.value as typeof schedule)} className={`${SELECT} w-[8rem]`}>
          <option value="hourly">{tr('Every hour')}</option>
          <option value="daily">{tr('Every day')}</option>
          <option value="weekly">{tr('Every week')}</option>
          <option value="monthly">{tr('Every month')}</option>
        </select>
        {schedule === 'weekly' && (
          <select aria-label={tr('Day of the week')} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))} className={`${SELECT} w-[8rem]`}>
            {DAYS.map((d, i) => (
              <option key={d} value={i}>
                {tr(d)}
              </option>
            ))}
          </select>
        )}
        <input aria-label={schedule === 'hourly' ? tr('Minute of the hour (the hour is ignored)') : tr('Time of day')} title={schedule === 'hourly' ? tr('Only the minutes count for an hourly schedule') : tr("In the server's time zone")} type="time" value={time} onChange={(e) => setTime(e.target.value || '00:00')} className={`${INPUT} w-[7rem]`} />
        <span className="text-[0.76rem] text-ink-2">{tr('keep')}</span>
        <input aria-label={tr('Snapshots to keep')} value={keep} onChange={(e) => setKeep(e.target.value.replace(/\D/g, ''))} placeholder={String(KEEP[schedule])} className={`${INPUT} w-[4.5rem]`} />
      </div>
      {target?.kind === 'zfs' && (
        <label className="mt-[0.6rem] inline-flex cursor-pointer items-center gap-[0.4rem] text-[0.76rem] text-ink-2">
          <input type="checkbox" checked={recursive} onChange={(e) => setRecursive(e.target.checked)} /> {tr('Also the datasets below it')}
        </label>
      )}
      <div className="mt-[0.6rem] flex items-center gap-[0.6rem]">
        <p className="min-w-0 flex-1 text-[0.72rem] text-ink-2">
          {problem ??
            (target?.kind === 'lvm'
              ? tr('Each LVM snapshot reserves room in its volume group (a fifth of the volume, or what is free): keep few of them.')
              : schedule === 'monthly'
                ? tr('Taken on the first day of the month. Older snapshots of this schedule are deleted; snapshots taken by hand are never touched.')
                : tr('Older snapshots of this schedule are deleted; snapshots taken by hand are never touched.'))}
        </p>
        <Btn onClick={onCancel}>{tr('Cancel')}</Btn>
        <Btn type="submit" variant="primary" disabled={!!problem || save.isPending}>
          {save.isPending ? tr('Saving…') : initial ? tr('Save') : tr('Add schedule')}
        </Btn>
      </div>
    </form>
  );
}
