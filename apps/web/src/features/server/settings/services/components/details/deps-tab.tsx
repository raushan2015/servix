// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostServiceDetail } from '@servix/types';
import { t } from '@/lib/i18n';

/** Dependencies tab: what the unit needs, orders after, and what pulls it in. */
export function DepsTab({ d, onPick }: { d: HostServiceDetail; onPick: (unit: string) => void }) {
  const groups: [string, string, string[]][] = [
    ['Requires', 'Must be running for this service', d.requires],
    ['Wants', 'Started with it if possible', d.wants],
    ['After', 'Starts after these', d.after],
    ['Wanted By', 'Targets that start it at boot', d.wantedBy],
    ['Required By', 'Stop together with this service', d.requiredBy],
  ];
  if (groups.every(([, , u]) => !u.length)) return <p className="text-[0.74rem] text-ink-2">{t('No dependencies are recorded')}{d.file?.includes('init.d') ? t(' (init scripts declare them in their LSB header, shown under Configuration)') : ''}.</p>;
  return (
    <div className="min-h-0 flex-1 space-y-[0.45rem] overflow-y-auto pr-[0.2rem]">
      {groups
        .filter(([, , u]) => u.length)
        .map(([label, hint, units]) => (
          <div key={label}>
            <p className="text-[0.72rem] text-white">
              {label} <span className="text-ink-2">· {hint}</span>
            </p>
            <div className="mt-[0.2rem] flex flex-wrap gap-[0.3rem]">
              {units.map((u) => (
                <button key={u} type="button" onClick={() => onPick(u)} disabled={!u.endsWith('.service')} title={u.endsWith('.service') ? t('Show {u}', { u }) : u} className="rounded-[0.25rem] border border-line-strong bg-white/5 px-[0.35rem] py-[0.1rem] font-mono text-[0.64rem] text-ink enabled:hover:border-brand/60 enabled:hover:text-white disabled:cursor-default">
                  {u}
                </button>
              ))}
            </div>
          </div>
        ))}
    </div>
  );
}
