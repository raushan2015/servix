// Author: RAUSHAN KUMAR CHAUDHARY
import type { SkillItem } from '@servix/types';
import { Apple, FileCode2, KeyRound, Scale } from 'lucide-react';
import { categoryLabel } from '../skills-format';
import { t } from '@/lib/i18n';

/** One skill in the library grid. */
export function SkillCard({ skill, selected, onSelect }: { skill: SkillItem; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex h-[8.4rem] flex-col rounded-[0.55rem] border bg-panel p-[0.75rem] text-left transition-colors ${selected ? 'border-brand shadow-[0_0_0_1px_#1e6bff]' : 'border-line hover:border-brand/50'} ${skill.linux ? '' : 'opacity-60'}`}
    >
      <span className="flex items-start justify-between gap-[0.5rem]">
        <span className="truncate text-[0.86rem] font-semibold text-white">{skill.name}</span>
        {skill.installed && <span className="shrink-0 rounded-[0.3rem] border border-green/40 bg-green/10 px-[0.35rem] text-[0.62rem] text-green">{t('On this server')}</span>}
      </span>
      <span className="mt-[0.15rem] text-[0.66rem] text-muted">
        {categoryLabel(skill.category)} · {skill.tier === 'bundled' ? 'core' : skill.tier}
      </span>
      <span className="mt-[0.35rem] line-clamp-2 text-[0.74rem] leading-[1.05rem] text-ink-2">{skill.description}</span>
      <span className="mt-auto flex items-center gap-[0.55rem] text-[0.64rem] text-ink-2">
        {skill.scriptFiles.length > 0 && (
          <span className="flex items-center gap-[0.2rem]" title={t('Includes scripts')}>
            <FileCode2 className="h-[0.75rem] w-[0.75rem] text-amber" /> {skill.scriptFiles.length}
          </span>
        )}
        {skill.envVars.length > 0 && (
          <span className="flex items-center gap-[0.2rem]" title={t('Needs {v1}', { v1: skill.envVars.join(', ') })}>
            <KeyRound className="h-[0.75rem] w-[0.75rem]" /> {t('keys')}
          </span>
        )}
        {!skill.linux && (
          <span className="flex items-center gap-[0.2rem]">
            <Apple className="h-[0.75rem] w-[0.75rem]" /> {t('macOS only')}
          </span>
        )}
        {skill.hermesSpecific && <span title={t('Written for Hermes Agent; some steps name Hermes-only tools')}>{t('Hermes-flavoured')}</span>}
        <span className="ml-auto flex items-center gap-[0.2rem]">
          <Scale className="h-[0.7rem] w-[0.7rem]" /> {skill.license}
        </span>
      </span>
    </button>
  );
}
