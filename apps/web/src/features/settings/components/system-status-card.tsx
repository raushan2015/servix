// Author: RAUSHAN KUMAR CHAUDHARY
import type { SettingsOverview } from '@servix/types';
import { BrainCircuit, Database, FolderOpen, Network, Timer, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n';

const ICON: Record<string, LucideIcon> = { database: Database, api: Network, ai: BrainCircuit, storage: FolderOpen, jobs: Timer };
const LOOK = {
  online: ['Online', 'text-green'],
  degraded: ['Degraded', 'text-amber'],
  offline: ['Offline', 'text-red'],
  not_configured: ['Not set up', 'text-ink-2'],
} as const;

export function SystemStatusCard({ data }: { data?: SettingsOverview }) {
  const allOk = data?.status.every((s) => s.state === 'online');
  return (
    <section className="rounded-card border border-line bg-panel px-[1rem] pt-[0.85rem] pb-[0.7rem]">
      <h2 className="text-[0.95rem] font-semibold text-white">{t('System Status')}</h2>
      {data && (
        <span className={`mt-[0.5rem] inline-flex h-[1.55rem] items-center gap-[0.4rem] rounded-[0.35rem] border px-[0.6rem] text-[0.72rem] ${allOk ? 'border-green/30 bg-green/10 text-green' : 'border-amber/30 bg-amber/10 text-amber'}`}>
          <span className={`h-[0.5rem] w-[0.5rem] rounded-full ${allOk ? 'bg-green' : 'bg-amber'}`} /> {allOk ? t('All Systems Operational') : t('Some systems need attention')}
        </span>
      )}
      <ul className="mt-[0.7rem] space-y-[0.55rem] border-t border-line pt-[0.7rem]">
        {data?.status.map((s) => {
          const Icon = ICON[s.key]!;
          const [label, tone] = LOOK[s.state];
          return (
            <li key={s.key} className="flex items-center gap-[0.8rem] text-[0.78rem]" title={s.detail ?? undefined}>
              <Icon className="h-[1rem] w-[1rem] text-ink-2" strokeWidth={1.8} />
              <span className="flex-1 text-ink">{s.label}</span>
              <span className={tone}>{label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
