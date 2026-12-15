// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogCategory, LogSource } from '@servix/types';
import { Plus } from 'lucide-react';
import { CATEGORIES } from '../logs-format';
import { t } from '@/lib/i18n';

/** One pill per category with its number of sources, and Custom Logs (add a file). */
export function LogTabs({ sources, active, onTab, onCustom }: { sources: LogSource[]; active: LogCategory; onTab: (c: LogCategory) => void; onCustom: () => void }) {
  const count = (c: LogCategory) => sources.filter((s) => s.category === c).length;
  const custom = count('custom');
  return (
    <div role="tablist" className="flex h-[2.45rem] shrink-0 items-center gap-[0.55rem]">
      {CATEGORIES.filter((c) => c.id !== 'custom' || custom > 0).map(({ id, label, icon: Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={active === id} onClick={() => onTab(id)} className={`flex h-full items-center gap-[0.5rem] rounded-[0.4rem] border px-[0.95rem] text-[0.78rem] whitespace-nowrap ${active === id ? 'border-brand-deep bg-brand-deep text-white' : 'border-line-strong bg-panel text-ink hover:border-brand/60'}`}>
          <Icon className="h-[0.9rem] w-[0.9rem]" />
          {label} ({count(id)})
        </button>
      ))}
      <button type="button" onClick={onCustom} className="ml-auto flex h-full items-center gap-[0.5rem] rounded-[0.4rem] border border-line-strong bg-panel px-[0.9rem] text-[0.78rem] text-ink hover:border-brand/60">
        <Plus className="h-[0.95rem] w-[0.95rem]" /> {t('Custom Logs')}
      </button>
    </div>
  );
}
