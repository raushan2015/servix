// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BackupJobDef } from '@servix/types';
import { useState } from 'react';
import { Field, SelectInput, TextArea, TextInput } from '@/components/form/fields';
import { FormDialog } from '@/components/form/form-dialog';
import { t, tk } from '@/lib/i18n';

export type BackupJobForm = Pick<BackupJobDef, 'name' | 'sources' | 'destination' | 'schedule' | 'time' | 'weekday' | 'keep' | 'active'>;
const DAYS = [tk('Sunday'), tk('Monday'), tk('Tuesday'), tk('Wednesday'), tk('Thursday'), tk('Friday'), tk('Saturday')];

/** Create or edit a backup job: which folders, where the archives go, when, and how many to keep. */
export function BackupJobDialog({ job, onSave, onClose }: { job?: BackupJobDef; onSave: (j: BackupJobForm) => Promise<unknown>; onClose: () => void }) {
  const [name, setName] = useState(job?.name ?? '');
  const [sources, setSources] = useState(job?.sources.join('\n') ?? '/etc\n/home');
  const [destination, setDestination] = useState(job?.destination ?? '/var/backups/servix');
  const [schedule, setSchedule] = useState<BackupJobDef['schedule']>(job?.schedule ?? 'daily');
  const [time, setTime] = useState(job?.time ?? '03:00');
  const [weekday, setWeekday] = useState(job?.weekday ?? 0);
  const [keep, setKeep] = useState(String(job?.keep ?? 7));
  const list = sources.split('\n').map((s) => s.trim()).filter(Boolean);
  return (
    <FormDialog
      id="backup-job"
      title={job ? t('Edit Backup Job') : t('New Backup Job')}
      subtitle={t('A compressed tar archive of the chosen folders, written on this server.')}
      submit={job ? t('Save Job') : t('Create Job')}
      width="36rem"
      disabled={!name.trim() || !list.length || !destination.trim()}
      onSubmit={() => onSave({ name: name.trim(), sources: list, destination: destination.trim(), schedule, time, weekday, keep: Number(keep) || 7, active: job?.active ?? true })}
      onClose={onClose}
    >
      <Field label={t('Name')} required>
        <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Configuration and home folders')} maxLength={60} />
      </Field>
      <Field label={t('Folders or files to back up')} required hint={t('One absolute path per line.')}>
        <TextArea value={sources} onChange={(e) => setSources(e.target.value)} className="h-[5.5rem] font-mono text-[0.78rem]" />
      </Field>
      <Field label={t('Write archives to')} required hint={t('A folder on this server — ideally on another disk or a mounted network share.')}>
        <TextInput value={destination} onChange={(e) => setDestination(e.target.value)} className="font-mono text-[0.78rem]" />
      </Field>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.7rem]">
        <Field label={t('Schedule')}>
          <SelectInput value={schedule} onChange={(e) => setSchedule(e.target.value as BackupJobDef['schedule'])}>
            <option value="manual">{t('Manual only')}</option>
            <option value="hourly">{t('Hourly')}</option>
            <option value="daily">{t('Daily')}</option>
            <option value="weekly">{t('Weekly')}</option>
            <option value="monthly">{t('Monthly (1st)')}</option>
          </SelectInput>
        </Field>
        {schedule === 'weekly' ? (
          <Field label={t('Day')}>
            <SelectInput value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {t(d)}
                </option>
              ))}
            </SelectInput>
          </Field>
        ) : (
          <span />
        )}
        {schedule !== 'manual' && (
          <Field label={schedule === 'hourly' ? t('At minute (HH ignored)') : t('Time (server time)')}>
            <TextInput type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </Field>
        )}
      </div>
      <Field label={t('Archives to keep')} hint={t('Older archives of this job are deleted after each successful run.')}>
        <TextInput type="number" min={1} max={365} value={keep} onChange={(e) => setKeep(e.target.value)} className="w-[7rem]" />
      </Field>
    </FormDialog>
  );
}
