// Author: RAUSHAN KUMAR CHAUDHARY
import { t as tr, tk } from '@/lib/i18n';

export const MONITORING_TABS = [tk('Overview'), tk('System Metrics'), tk('Services'), tk('Alerts'), tk('Notification Settings')] as const;
export type MonitoringTab = (typeof MONITORING_TABS)[number];

/** Section filter for the Monitoring page. Containers, VMs, storage and network have their own pages. */
export function NavTabs({ active, onChange }: { active: MonitoringTab; onChange: (t: MonitoringTab) => void }) {
  return (
    <div role="tablist" className="flex flex-wrap items-center gap-2">
      {MONITORING_TABS.map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tab === active}
          onClick={() => onChange(tab)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === active ? 'bg-blue-600 text-white' : 'border border-white/5 bg-white/5 text-ink-2 hover:bg-white/10 hover:text-white'}`}
        >
          {tr(tab)}
        </button>
      ))}
    </div>
  );
}
