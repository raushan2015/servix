// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServerTool } from '@servix/types';
import { Check, type LucideProps } from 'lucide-react';
import type { ComponentType } from 'react';
import { Panel } from '../../components/panel';
import { t as tr } from '@/lib/i18n';

/** One group of the checklist: a tick box, the tool's name and its one-line purpose. */
export function ToolGroupCard({ title, icon, tools, ticked, canManage, onToggle }: { title: string; icon: ComponentType<LucideProps>; tools: ServerTool[]; ticked: Set<string>; canManage: boolean; onToggle: (key: string) => void }) {
  if (!tools.length) return null;
  const missing = tools.filter((t) => !t.installed).length;
  return (
    <Panel title={title} subtitle={missing ? tr('{v1} of {length} installed', { v1: tools.length - missing, length: tools.length }) : tr('All installed')} icon={icon} tight>
      <ul className="flex flex-col divide-y divide-line px-[0.8rem] pb-[0.4rem]">
        {tools.map((t) => {
          const off = t.installed || !t.available || !canManage;
          return (
            <li key={t.key}>
              <label className={`grid grid-cols-[1.1rem_minmax(0,1fr)_auto] items-center gap-[0.7rem] py-[0.5rem] ${off ? '' : 'cursor-pointer'}`}>
                {t.installed ? (
                  <span className="flex h-[1.05rem] w-[1.05rem] items-center justify-center rounded-[0.25rem] bg-green/20 text-green" aria-label={tr('Installed')}>
                    <Check className="h-[0.8rem] w-[0.8rem]" strokeWidth={3} />
                  </span>
                ) : (
                  <input type="checkbox" checked={ticked.has(t.key)} disabled={off} onChange={() => onToggle(t.key)} aria-label={tr('Install {name}', { name: t.name })} className="h-[1.05rem] w-[1.05rem] accent-[#1e6bff] disabled:opacity-40" />
                )}
                <span className="min-w-0">
                  <span className="block truncate text-[0.8rem] font-medium text-white">{t.name}</span>
                  <span className="block truncate text-[0.68rem] text-ink-2" title={tr('{description} Used by {usedBy}.', { description: t.description, usedBy: t.usedBy })}>
                    {t.description} <span className="opacity-70">{tr('Used by {usedBy}.', { usedBy: t.usedBy })}</span>
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-[0.5rem] py-[0.1rem] text-[0.62rem] ${t.installed ? 'bg-green/15 text-green' : t.available ? 'bg-white/8 text-ink-2' : 'bg-amber/15 text-amber'}`} title={t.packages.length ? tr('Packages: {v1}', { v1: t.packages.join(', ') }) : undefined}>
                  {t.installed ? tr('Installed') : t.available ? tr('Not installed') : tr('Not in package source')}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
