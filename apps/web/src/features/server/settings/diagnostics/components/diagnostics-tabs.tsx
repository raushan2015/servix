// Author: RAUSHAN KUMAR CHAUDHARY
import { t as tr, tk } from '@/lib/i18n';

export const DIAGNOSTIC_TABS = [tk('Overview'), tk('System Checks'), tk('Hardware Diagnostics'), tk('Network Diagnostics'), tk('Storage Diagnostics'), tk('Service Diagnostics'), tk('Report & Export')] as const;
export type DiagnosticTab = (typeof DIAGNOSTIC_TABS)[number];

/** Section filter for the Diagnostics page. */
export function DiagnosticsTabs({ active, onChange }: { active: DiagnosticTab; onChange: (t: DiagnosticTab) => void }) {
  return (
    <div role="tablist" className="mb-2 flex flex-wrap items-center gap-2">
      {DIAGNOSTIC_TABS.map((tab) => (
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
