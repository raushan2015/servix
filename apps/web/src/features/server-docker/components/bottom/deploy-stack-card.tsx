// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StackTemplate } from '@servix/types';
import { Box, Layers } from 'lucide-react';
import { useState } from 'react';
import { BrandIcon } from '@/components/brand/brand-icon';
import { useStackTemplates } from '../../api/queries';
import type { DeploySource } from '../dialogs/deploy-stack-dialog';
import { t as tr } from '@/lib/i18n';

const LOGO: Record<string, React.ReactNode> = {
  mern: <BrandIcon brand="mongodb" size="1.6rem" />,
  lamp: <span className="flex h-[1.6rem] w-[1.6rem] items-center justify-center rounded-[0.3rem] bg-[#777bb4] text-[0.6rem] font-bold text-white">{tr('php')}</span>,
  monitoring: <BrandIcon brand="grafana" size="1.6rem" />,
};

/** Deploy Full Stack: templates, Git or custom compose. */
export function DeployStackCard({ onDeploy }: { onDeploy: (s: DeploySource) => void }) {
  const [tab, setTab] = useState<'template' | 'git' | 'custom'>('template');
  const { data } = useStackTemplates();
  const row = (logo: React.ReactNode, name: string, sub: string, go: () => void) => (
    <li key={name} className="flex items-center gap-[0.65rem] rounded-[0.4rem] border border-line bg-panel-2/60 px-[0.6rem] py-[0.3rem]">
      <span className="flex h-[1.9rem] w-[1.9rem] items-center justify-center">{logo}</span>
      <span className="min-w-0 flex-1 leading-[0.95rem]">
        <span className="block text-[0.74rem] text-white">{name}</span>
        <span className="block truncate text-[0.62rem] text-ink-2">{sub}</span>
      </span>
      <button type="button" onClick={go} className="h-[1.75rem] rounded-[0.3rem] bg-brand-deep px-[0.9rem] text-[0.72rem] text-white hover:bg-brand">
        {tr('Deploy')}
      </button>
    </li>
  );
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.65rem]">
      <header className="flex items-start gap-[0.6rem]">
        <Layers className="mt-[0.15rem] h-[1.2rem] w-[1.2rem] text-brand-2" />
        <div>
          <h2 className="text-[0.95rem] font-semibold text-white">{tr('Deploy Full Stack')}</h2>
          <p className="text-[0.7rem] text-ink-2">{tr('Deploy multi-container applications using Docker Compose.')}</p>
        </div>
      </header>
      <div role="tablist" className="mt-[0.5rem] flex border-b border-line text-[0.72rem]">
        {(
          [
            ['template', 'From Template'],
            ['git', 'From Git'],
            ['custom', 'Custom'],
          ] as const
        ).map(([id, l]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`h-[1.8rem] px-[0.8rem] ${tab === id ? 'bg-brand/15 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink'}`}>
            {l}
          </button>
        ))}
      </div>
      <ul className="scrollbar-thin mt-[0.45rem] min-h-0 flex-1 space-y-[0.35rem] overflow-y-auto pb-[0.5rem]">
        {tab === 'template' &&
          (data ?? []).map((t: StackTemplate) => row(LOGO[t.key] ?? <Box className="h-[1.3rem] w-[1.3rem] text-brand-2" />, t.name, t.description, () => onDeploy({ kind: 'template', template: t })))}
        {tab === 'template' && row(<Box className="h-[1.3rem] w-[1.3rem] text-ink" />, tr('Custom Stack'), tr('Use your own docker-compose.yml'), () => onDeploy({ kind: 'custom' }))}
        {tab === 'git' && row(<BrandIcon brand="github" size="1.5rem" />, tr('From a Git repository'), tr('Clones the repo and runs its compose file'), () => onDeploy({ kind: 'git' }))}
        {tab === 'custom' && row(<Box className="h-[1.3rem] w-[1.3rem] text-ink" />, tr('Paste docker-compose.yml'), tr('Any compose file'), () => onDeploy({ kind: 'custom' }))}
      </ul>
    </section>
  );
}
