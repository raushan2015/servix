// Author: RAUSHAN KUMAR CHAUDHARY
import { Btn } from '@/features/server/settings/components/btn';
import { t as tr, tk } from '@/lib/i18n';

const TABS = [
  tk('Overview'),
  tk('Backups'),
  tk('Restore'),
  tk('Snapshots'),
  tk('RAID Configuration'),
  tk('Replication'),
  tk('Disaster Recovery'),
  tk('Settings'),
];

export function BackupNav({ active, onSelect }: { active: string; onSelect: (t: string) => void }) {
  return (
    <div role="tablist" className="flex gap-[0.4rem] overflow-x-auto pb-[0.2rem]">
      {TABS.map((t) => {
        const slug = t.toLowerCase().replace(/ /g, '-');
        const isActive = active === slug;
        return (
          <button
            key={slug}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(slug)}
            className={`h-[1.95rem] shrink-0 rounded-[0.3rem] border px-[1rem] text-[0.8rem] font-medium whitespace-nowrap transition-colors ${
              isActive ? 'border-brand bg-brand text-white' : 'border-transparent text-ink-2 hover:bg-white/[0.04] hover:text-white'
            }`}
          >
            {tr(t)}
          </button>
        );
      })}
    </div>
  );
}
