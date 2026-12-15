// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { BookOpenCheck, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/page/page-header';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useMe } from '@/features/profile/api/queries';
import { useSkillLibrary } from './api/queries';
import { SkillCard } from './components/skill-card';
import { SkillDetail } from './components/skill-detail';
import { SkillScriptsToggle } from './components/skill-scripts-toggle';
import { SkillUpdates } from './components/skill-updates';
import { categoryLabel } from './skills-format';
import { t } from '@/lib/i18n';

type Show = 'all' | 'used' | 'core' | 'optional';

/** AI › Skills: the library of skills, and which of them are on the server for every AI agent there. */
export function SkillsView() {
  const { activeId } = useActiveServer();
  return <SkillsWorkspace key={activeId} />;
}

function SkillsWorkspace() {
  const { isRemote, activeServer, hasScope } = useActiveServer();
  const { data: library } = useSkillLibrary();
  const me = useMe();
  const perms = me.data?.permissions ?? [];
  const canManage =
    perms.includes('server:manage') &&
    (!isRemote || (activeServer.supportsRemoteAdmin && hasScope('ai:agents')));
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [selected, setSelected] = useState<string | null>(null);

  const categories = useMemo(() => [...new Set((library?.skills ?? []).map((s) => s.category.split('/')[0]!))].sort(), [library]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (library?.skills ?? []).filter(
      (s) =>
        (!needle || `${s.name} ${s.description} ${s.tags.join(' ')} ${s.category}`.toLowerCase().includes(needle)) &&
        (!category || s.category.split('/')[0] === category) &&
        (show === 'all' || (show === 'used' ? s.installed : show === 'core' ? s.tier === 'bundled' : s.tier !== 'bundled')),
    );
  }, [library, q, category, show]);

  const total = library?.skills.length ?? 0;
  const used = library?.skills.filter((s) => s.installed).length ?? 0;
  const pill = (v: Show, label: string) => (
    <button type="button" onClick={() => setShow(v)} aria-pressed={show === v} className={`h-[2rem] rounded-[0.4rem] px-[0.75rem] text-[0.78rem] ${show === v ? 'bg-[#0d3a8a] text-white' : 'text-ink-2 hover:text-ink'}`}>
      {label}
    </button>
  );

  return (
    <>
      <section className="lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.4rem]">
        <PageHeader title={t('Skills')} subtitle={t('Packaged know-how for the AI agents on this server: an agent reads a skill before a job it fits. What you put on the server, every agent there finds — in AI Chat and in a terminal.')} />
        <div className="mt-[0.7rem] flex flex-wrap items-center gap-[0.6rem]">
          <span className="flex items-center gap-[0.45rem] rounded-[0.5rem] border border-line bg-panel px-[0.8rem] py-[0.5rem] text-[0.8rem] text-ink">
            <BookOpenCheck className="h-[1rem] w-[1rem] text-brand-2" /> <strong className="text-white">{total}</strong> {t('skills ·')} <strong className="text-white">{used}</strong> {t('on this server')}
          </span>
          {library && <SkillScriptsToggle allow={library.settings.allowScripts} canManage={canManage} />}
          {library && canManage && <SkillUpdates />}
          <p className="text-[0.7rem] text-muted">{t('Imported from Hermes Agent by Nous Research and Archify by tt-a1i (MIT / Apache-2.0), pinned versions — see Source in each skill.')}</p>
        </div>
        <div className="mt-[0.7rem] flex flex-wrap items-center gap-[0.5rem]">
          <label className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-[0.65rem] h-[0.9rem] w-[0.9rem] -translate-y-1/2 text-ink-2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search skills…')} className="h-[2.2rem] w-[16rem] max-lg:max-w-full rounded-[0.4rem] border border-line-strong bg-field pl-[2rem] text-[0.8rem] text-ink outline-none focus:border-brand" />
          </label>
          <select aria-label={t('Category')} value={category} onChange={(e) => setCategory(e.target.value)} className="h-[2.2rem] rounded-[0.4rem] border border-line-strong bg-field px-[0.5rem] text-[0.8rem] text-ink">
            <option value="">{t('All categories')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
          <div className="flex rounded-[0.45rem] border border-line bg-field p-[0.15rem]">
            {pill('all', t('All'))}
            {pill('used', t('On this server'))}
            {pill('core', t('Core'))}
            {pill('optional', t('Optional'))}
          </div>
          <span className="ml-auto text-[0.74rem] text-ink-2">{t('{length} shown', { length: shown.length })}</span>
        </div>
        <div className="scrollbar-thin mt-[0.7rem] min-h-0 flex-1 overflow-y-auto pr-[0.2rem] pb-[0.4rem]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[0.55rem]">
            {shown.map((s) => (
              <SkillCard key={s.key} skill={s} selected={selected === s.key} onSelect={() => setSelected(s.key)} />
            ))}
          </div>
          {library && !shown.length && <p className="py-[2rem] text-center text-[0.85rem] text-ink-2">{t('No skills match.')}</p>}
        </div>
      </section>
      <div className="lg:col-start-3 lg:row-start-1 flex min-h-0 w-[24rem] max-lg:max-w-full flex-col pt-[0.4rem]">
        {library && selected ? (
          <SkillDetail skillKey={selected} library={library} canEdit={canManage} onClose={() => setSelected(null)} />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center rounded-card border border-dashed border-line p-[1.2rem] text-center text-[0.8rem] text-ink-2">
            <p>{t('Select a skill to read it and put it on the server.')}</p>
            <p className="mt-[0.5rem] text-[0.72rem] text-muted">{t('Skills go into the home folder the agents run in, as .agents/skills (Codex, Gemini CLI and others) and .claude/skills (Claude Code, Copilot CLI).')}</p>
          </div>
        )}
      </div>
    </>
  );
}
