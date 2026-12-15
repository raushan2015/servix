// Author: RAUSHAN KUMAR CHAUDHARY
import { SERVICE_TABS, type ServiceTab } from '../systems-format';
import { t as tr } from '@/lib/i18n';

export function ServiceTabs({ active, counts, onChange }: { active: ServiceTab; counts: Record<ServiceTab, number>; onChange: (t: ServiceTab) => void }) {
  return (
    <div role="tablist" aria-label={tr('Infrastructure')} className="flex border-b border-line px-[0.5rem]">
      {SERVICE_TABS.map(({ id, label }) => {
        const on = id === active;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={on}
            title={tr('{v1} item{v2}', { v1: counts[id], v2: counts[id] === 1 ? '' : 's' })}
            onClick={() => onChange(id)}
            className={
              'h-[2rem] rounded-t-[0.35rem] border border-b-0 px-[1.1rem] text-[0.74rem] transition ' +
              (on ? 'border-brand bg-brand-deep text-white' : 'border-line bg-panel-2/70 text-ink hover:bg-panel-3')
            }
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
