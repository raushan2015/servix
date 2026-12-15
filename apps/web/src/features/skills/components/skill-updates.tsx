// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Download, RefreshCw } from 'lucide-react';
import { useCheckSkillUpdates } from '../api/actions/use-check-skill-updates';
import { useUpdateSkills } from '../api/actions/use-update-skills';
import { useSkillUpdates } from '../api/queries';
import { t } from '@/lib/i18n';

const short = (commit: string) => commit.slice(0, 7);

/**
 * The library's updates: whether the places the skills come from have published newer ones,
 * and the button that takes them. The library is the server's, so only who manages the server sees this.
 */
export function SkillUpdates() {
  const updates = useSkillUpdates(true);
  const check = useCheckSkillUpdates();
  const update = useUpdateSkills();
  const sources = updates.data ?? [];
  const newer = sources.filter((s) => s.available);
  const failed = sources.filter((s) => s.error);
  const busy = update.isPending || check.isPending || updates.isLoading;
  const error = update.error ?? check.error ?? updates.error;

  const status = update.isPending
    ? t('Downloading and checking the new skills…')
    : updates.isLoading || check.isPending
      ? t('Looking for newer skills…')
      : error
        ? error.message
        : newer.length
          ? t('Newer skills are published: {v1}', { v1: newer.map((s) => `${s.name} (${short(s.current.commit)} → ${short(s.latest!.commit)})`).join(', ') })
          : failed.length === sources.length && sources.length
            ? failed[0]!.error!
            : t('The skills are up to date ({v1}).', { v1: sources.map((s) => `${s.name} ${short(s.current.commit)}`).join(', ') });

  return (
    <div className="flex items-center gap-[0.7rem] rounded-[0.5rem] border border-line bg-panel px-[0.8rem] py-[0.5rem]">
      <div className="min-w-0">
        <p className="text-[0.8rem] font-medium text-white">{t('Skill updates')}</p>
        <p className={`text-[0.7rem] ${error ? 'text-red' : 'text-ink-2'}`} aria-live="polite">
          {status}
        </p>
      </div>
      {newer.length > 0 ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => update.mutate(newer.map((s) => s.id))}
          className="flex h-[2rem] shrink-0 items-center gap-[0.35rem] rounded-[0.4rem] bg-brand px-[0.75rem] text-[0.78rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
        >
          <Download className="h-[0.85rem] w-[0.85rem]" /> {t('Update')}
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => check.mutate()}
          className="flex h-[2rem] shrink-0 items-center gap-[0.35rem] rounded-[0.4rem] border border-line-strong px-[0.75rem] text-[0.78rem] text-ink hover:border-brand/60 disabled:opacity-50"
        >
          <RefreshCw className={`h-[0.85rem] w-[0.85rem] ${check.isPending ? 'animate-spin' : ''}`} /> {t('Check')}
        </button>
      )}
    </div>
  );
}
