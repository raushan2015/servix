// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SkillLibrary } from '@servix/types';
import { ExternalLink, X } from 'lucide-react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Toggle } from '@/components/form/toggle';
import { useSetInstalledSkills } from '../api/actions/use-set-installed-skills';
import { useSkill } from '../api/queries';
import { categoryLabel, kb } from '../skills-format';
import { t } from '@/lib/i18n';

/**
 * Right panel: one skill — whether it is on the server, what it needs, where it came from,
 * and its SKILL.md as the agents will read it.
 */
export function SkillDetail({ skillKey, library, canEdit, onClose }: { skillKey: string; library: SkillLibrary; canEdit: boolean; onClose: () => void }) {
  const { data: skill } = useSkill(skillKey);
  const setInstalled = useSetInstalledSkills();
  const item = library.skills.find((s) => s.key === skillKey);
  if (!item) return null;
  const installed = library.settings.installed.includes(item.key);
  const facts: [string, string][] = [
    ['Category', `${categoryLabel(item.category)} · ${item.tier === 'bundled' ? 'core' : item.tier}`],
    ['Source', `${item.source === 'archify' ? 'Archify' : 'Hermes Agent'} · ${item.author}`],
    ['License · version', `${item.license} · ${item.version}`],
    ['Runs on', item.linux ? 'Linux servers' : `${item.platforms.join(', ')} only — not on a Linux server`],
    ['Files', `${item.files.length} (${kb(item.sizeBytes)})${item.scriptFiles.length ? ` · ${item.scriptFiles.length} script${item.scriptFiles.length > 1 ? 's' : ''}` : ''}`],
    ...(item.pythonDeps.length ? [['Python packages', item.pythonDeps.join(', ')] as [string, string]] : []),
    ...(item.commands.length ? [['Commands', item.commands.join(', ')] as [string, string]] : []),
    ...(item.envVars.length ? [['Needs keys', item.envVars.join(', ')] as [string, string]] : []),
  ];

  return (
    <section className="relative flex min-h-0 flex-1 flex-col rounded-card border border-line bg-panel px-[1rem] pt-[0.9rem] pb-[0.8rem]">
      <button type="button" aria-label={t('Close')} onClick={onClose} className="absolute top-[0.7rem] right-[0.7rem] text-ink-2 hover:text-white">
        <X className="h-[1.05rem] w-[1.05rem]" />
      </button>
      <h2 className="pr-[1.5rem] text-[1.1rem] font-semibold text-white">{item.name}</h2>
      <p className="mt-[0.2rem] text-[0.78rem] text-ink-2">{item.description}</p>
      {item.hermesSpecific && <p className="mt-[0.4rem] rounded-[0.35rem] border border-amber/30 bg-amber/5 px-[0.5rem] py-[0.3rem] text-[0.7rem] text-amber">{t('Written for Hermes Agent: some steps name Hermes-only tools. Other agents are told to use their own tools instead.')}</p>}

      <div className="scrollbar-thin mt-[0.7rem] min-h-0 flex-1 space-y-[0.9rem] overflow-y-auto pr-[0.2rem]">
        {item.linux && (
          <div className="space-y-[0.45rem]">
            <div className="flex items-center justify-between gap-[0.6rem]">
              <span className="text-[0.8rem] text-ink">{t('On this server')}</span>
              <Toggle
                checked={installed}
                disabled={!canEdit || setInstalled.isPending}
                label={t('On this server')}
                onChange={(on) => setInstalled.mutate(on ? [...library.settings.installed, item.key] : library.settings.installed.filter((k) => k !== item.key))}
              />
            </div>
            <p className="text-[0.72rem] text-muted">{setInstalled.isError ? <span className="text-red">{setInstalled.error.message}</span> : t('Every AI agent on the server finds it: in AI Chat, and when you start an agent yourself in a terminal.')}</p>
          </div>
        )}

        <dl className="divide-y divide-line-soft text-[0.74rem]">
          {facts.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[7rem_minmax(0,1fr)] py-[0.3rem]">
              <dt className="text-ink-2">{k}</dt>
              <dd className="break-words text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {item.relatedSkills.length > 0 && <p className="text-[0.72rem] text-ink-2">{t('Related: {v1}', { v1: item.relatedSkills.join(', ') })}</p>}

        <div>
          <h3 className="mb-[0.35rem] flex items-center justify-between text-[0.72rem] font-semibold tracking-[0.05em] text-muted uppercase">
            {t('SKILL.md')}
            <a href={item.source === 'archify' ? 'https://github.com/tt-a1i/archify' : `https://github.com/NousResearch/hermes-agent/search?q=${encodeURIComponent(`name: ${item.name}`)}`} target="_blank" rel="noreferrer" className="flex items-center gap-[0.2rem] text-[0.68rem] font-normal tracking-normal text-link normal-case hover:underline">
              {t('Upstream')} <ExternalLink className="h-[0.7rem] w-[0.7rem]" />
            </a>
          </h3>
          <article className="skill-markdown rounded-[0.45rem] border border-line bg-[#020a14] p-[0.7rem] text-[0.74rem] leading-[1.15rem] text-ink [&_a]:text-link [&_code]:rounded [&_code]:bg-white/5 [&_code]:px-[0.2rem] [&_code]:text-[0.7rem] [&_h1]:mb-[0.4rem] [&_h1]:text-[0.95rem] [&_h1]:font-semibold [&_h1]:text-white [&_h2]:mt-[0.7rem] [&_h2]:mb-[0.3rem] [&_h2]:text-[0.85rem] [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mt-[0.5rem] [&_h3]:font-semibold [&_li]:ml-[1rem] [&_ol]:list-decimal [&_p]:my-[0.35rem] [&_pre]:my-[0.4rem] [&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-white/5 [&_pre]:p-[0.45rem] [&_table]:my-[0.4rem] [&_td]:border [&_td]:border-line [&_td]:px-[0.3rem] [&_th]:border [&_th]:border-line [&_th]:px-[0.3rem] [&_ul]:list-disc">
            {skill ? <Markdown remarkPlugins={[remarkGfm]}>{skill.markdown.replace(/^---[\s\S]*?\n---\n/, '')}</Markdown> : <p className="text-muted">{t('Loading…')}</p>}
          </article>
        </div>
      </div>
    </section>
  );
}
