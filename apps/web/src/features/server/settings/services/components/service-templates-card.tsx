// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { FileText } from 'lucide-react';
import { MenuButton, menuItem } from '@/components/menu-button';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { MAIN_TEMPLATES, TEMPLATES, type ServiceTemplate } from '../service-templates';
import { t as tr } from '@/lib/i18n';

const cell = 'h-[1.9rem] w-full min-w-0 px-[0.15rem] text-[0.6rem]';

/** Service Templates: presets for common applications (disabled when the runtime is missing). */
export function ServiceTemplatesCard({ runtimes, canCreate, onPick }: { runtimes: Record<string, string>; canCreate: boolean; onPick: (t: ServiceTemplate) => void }) {
  const ok = (t: ServiceTemplate) => canCreate && (!t.needs || !!runtimes[t.needs]);
  const why = (t: ServiceTemplate) => (t.needs && !runtimes[t.needs] ? `${t.needs} is not installed on this server` : undefined);
  const main = TEMPLATES.filter((t) => MAIN_TEMPLATES.includes(t.id));
  const more = TEMPLATES.filter((t) => !MAIN_TEMPLATES.includes(t.id));
  return (
    <Panel icon={FileText} title={tr('Service Templates')} subtitle={tr('Use templates for common services.')} compact>
      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.12fr)_minmax(0,1fr)_minmax(0,1.18fr)_minmax(0,0.82fr)] items-center gap-[0.3rem] px-[0.55rem] pb-[0.2rem]">
        {main.map((t) => (
          <Btn key={t.id} className={cell} disabled={!ok(t)} title={why(t)} onClick={() => onPick(t)}>
            {t.label}
          </Btn>
        ))}
        <MenuButton up label={tr('More templates')} trigger={<span className="leading-[0.8rem] whitespace-normal">{tr('More Templates')}</span>} className={`${cell} rounded-[0.35rem] border border-line-strong bg-[#071d39] text-ink hover:border-brand/60 disabled:opacity-45`}>
          {(close) =>
            more.map((t) => (
              <button key={t.id} type="button" role="menuitem" disabled={!ok(t)} title={why(t)} className={menuItem} onClick={() => (close(), onPick(t))}>
                {t.label}
              </button>
            ))
          }
        </MenuButton>
      </div>
    </Panel>
  );
}
