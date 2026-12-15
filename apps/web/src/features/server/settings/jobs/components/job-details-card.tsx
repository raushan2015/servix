// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ScheduledJob } from '@servix/types';
import { CalendarDays, Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '@/features/server/settings/components/btn';
import { IconTile } from '@/features/server/settings/components/icon-tile';
import { Panel } from '@/features/server/settings/components/panel';
import { CATEGORY } from '../jobs-format';
import { t } from '@/lib/i18n';

export interface JobDraft {
  name: string;
  description: string;
  command: string;
  schedule: string;
}

const field = 'h-[2.1rem] w-full rounded-[0.35rem] border border-line-strong bg-[#071528] px-[0.6rem] text-[0.78rem] text-white disabled:text-ink';

/** Name, description and command of the selected job, edited in place (Save appears once something changed). */
export function JobDetailsCard({ job, draft, dirty, saving, canManage, onDraft, onSave, onDiscard, onToggle, onEdit, onDelete }: { job: ScheduledJob | null; draft: JobDraft; dirty: boolean; saving: boolean; canManage: boolean; onDraft: (d: Partial<JobDraft>) => void; onSave: () => void; onDiscard: () => void; onToggle: (v: boolean) => void; onEdit?: () => void; onDelete?: () => void }) {
  const [copied, setCopied] = useState(false);
  const editable = !!job?.managed && canManage;
  return (
    <Panel
      icon={CalendarDays}
      title={t('Job Details')}
      subtitle={job && !job.managed ? t('Defined in {source} (read-only here).', { source: job.source }) : t('View and edit the selected scheduled job.')}
      className="min-h-0"
      actions={
        dirty ? (
          <>
            <Btn size="xs" onClick={onDiscard}>
              {t('Discard')}
            </Btn>
            <Btn variant="primary" size="xs" disabled={saving || !draft.name.trim() || !draft.command.trim()} onClick={onSave}>
              {saving ? t('Saving…') : t('Save')}
            </Btn>
          </>
        ) : editable ? (
          <>
            {onEdit && (
              <Btn size="xs" onClick={onEdit}>
                {t('Edit')}
              </Btn>
            )}
            {onDelete && (
              <Btn variant="danger" size="xs" onClick={onDelete}>
                {t('Delete')}
              </Btn>
            )}
          </>
        ) : undefined
      }
    >
      {!job ? (
        <p className="mx-[0.8rem] mt-[0.8rem] text-[0.78rem] text-ink-2">{t('Select a job in the list.')}</p>
      ) : (
        <div className="mx-[0.8rem] mt-[0.45rem] mb-[0.55rem] flex min-h-0 flex-1 flex-col justify-between">
          <div className="flex items-center gap-[0.8rem]">
            <IconTile icon={CATEGORY[job.category].icon} size="md" />
            <span className="min-w-0 flex-1 truncate text-[0.95rem] font-semibold text-white">{job.name}</span>
            <Toggle checked={job.enabled} disabled={!editable} onChange={onToggle} label={job.enabled ? t('Disable job') : t('Enable job')} />
            <span className={`text-[0.8rem] ${job.enabled ? 'text-green' : 'text-ink-2'}`}>{job.enabled ? t('Enabled') : t('Disabled')}</span>
          </div>
          <label className="grid grid-cols-[4.9rem_minmax(0,1fr)] items-center text-[0.78rem] text-ink">
            {t('Name')}
            <input value={draft.name} disabled={!editable} onChange={(e) => onDraft({ name: e.target.value })} className={field} />
          </label>
          <label className="grid grid-cols-[4.9rem_minmax(0,1fr)] items-center text-[0.78rem] text-ink">
            {t('Description')}
            <input value={draft.description} disabled={!editable} onChange={(e) => onDraft({ description: e.target.value })} className={field} />
          </label>
          <label className="grid grid-cols-[4.9rem_minmax(0,1fr)] items-center text-[0.78rem] text-ink">
            {t('Command')}
            <span className="relative">
              <input value={draft.command} disabled={!editable} onChange={(e) => onDraft({ command: e.target.value })} className={`${field} pr-[2.2rem] font-mono`} title={draft.command} />
              <button
                type="button"
                aria-label={t('Copy command')}
                onClick={() => {
                  void navigator.clipboard?.writeText(draft.command);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="absolute top-1/2 right-[0.5rem] -translate-y-1/2 text-ink hover:text-white"
              >
                {copied ? <Check className="h-[0.95rem] w-[0.95rem] text-green" /> : <Copy className="h-[0.95rem] w-[0.95rem]" />}
              </button>
            </span>
          </label>
        </div>
      )}
    </Panel>
  );
}
