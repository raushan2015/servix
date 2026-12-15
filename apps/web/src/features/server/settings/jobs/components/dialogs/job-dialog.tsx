// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { JobCategory } from '@servix/types';
import { CRON_PRESETS, describeCron, isValidCron, type JobInput } from '@servix/validation';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextArea, TextInput } from '@/components/form/fields';
import { Btn } from '@/features/server/settings/components/btn';
import { useSaveJob } from '../../api/actions/use-save-job';
import { CATEGORY, EDITABLE_CATEGORIES } from '../../jobs-format';
import { t } from '@/lib/i18n';

/** Add Job, Edit and Duplicate: every field of a Servix job. Commands run as root via /bin/sh. */
export function JobDialog({ initial, title, onSaved, onClose }: { initial?: Partial<JobInput>; title: string; onSaved: (name: string) => void; onClose: () => void }) {
  const [v, setV] = useState<JobInput>({ name: '', description: '', command: '', schedule: '0 2 * * *', category: 'custom', enabled: true, ...initial });
  const [error, setError] = useState<string>();
  const save = useSaveJob();
  const set = (p: Partial<JobInput>) => setV((cur) => ({ ...cur, ...p }));
  const validCron = isValidCron(v.schedule);
  return (
    <Dialog
      title={title}
      subtitle={t("Runs as root from the server's crontab. Every run's output and exit code are recorded.")}
      width="40rem"
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[22rem] truncate text-[0.78rem] text-red">{error}</p>}
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="primary"
            size="md"
            disabled={save.isPending || !v.name.trim() || !v.command.trim() || !validCron}
            onClick={async () => {
              setError(undefined);
              try {
                await save.mutateAsync(v);
                onSaved(v.name);
                onClose();
              } catch (e) {
                if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
              }
            }}
          >
            {save.isPending ? t('Saving…') : v.id ? t('Save Job') : t('Add Job')}
          </Btn>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-[0.8rem]">
        <Field label={t('Name')} required>
          <TextInput value={v.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('System Backup')} data-autofocus />
        </Field>
        <Field label={t('Category')}>
          <SelectInput value={v.category} onChange={(e) => set({ category: e.target.value as Exclude<JobCategory, 'system'> })}>
            {EDITABLE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY[c].label}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <div className="mt-[0.8rem]">
        <Field label={t('Description')}>
          <TextInput value={v.description} onChange={(e) => set({ description: e.target.value })} placeholder={t('Backup application and config data')} />
        </Field>
      </div>
      <div className="mt-[0.8rem]">
        <Field label={t('Command')} required hint={t('Shell command or script path. It runs with /bin/sh as root.')}>
          <TextArea rows={6} value={v.command} onChange={(e) => set({ command: e.target.value })} placeholder={t('/usr/local/bin/backup-system.sh')} className="min-h-[8.5rem] font-mono text-[0.8rem]" />
        </Field>
      </div>
      <div className="mt-[0.8rem] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_12rem] gap-[0.8rem]">
        <Field label={t('Schedule (cron)')} error={validCron ? undefined : describeCron(v.schedule)} hint={validCron ? describeCron(v.schedule) : undefined}>
          <TextInput value={v.schedule} onChange={(e) => set({ schedule: e.target.value })} invalid={!validCron} className="font-mono" />
        </Field>
        <Field label={t('Preset')}>
          <SelectInput value="" onChange={(e) => e.target.value && set({ schedule: e.target.value })}>
            <option value="">{t('Choose…')}</option>
            {CRON_PRESETS.map((p) => (
              <option key={p.expr} value={p.expr}>
                {p.label}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <label className="mt-[0.8rem] flex items-center gap-[0.5rem] text-[0.84rem] text-ink">
        <input type="checkbox" checked={v.enabled !== false} onChange={(e) => set({ enabled: e.target.checked })} /> {t('Enabled')}
      </label>
    </Dialog>
  );
}
