// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostHealthItem } from '@servix/types';
import { AlertCircle, Archive, CircuitBoard, Container, Fan, HardDrive, Monitor, Network, ShieldCheck, Thermometer, type LucideIcon } from 'lucide-react';
import { Card, Dot } from './card';
import { t } from '@/lib/i18n';

const ICON: Record<HostHealthItem['key'], LucideIcon> = {
  cpu_temp: Thermometer,
  board_temp: CircuitBoard,
  drives: HardDrive,
  fans: Fan,
  network: Network,
  docker: Container,
  virtualization: Monitor,
  backup: Archive,
};
const TONE = { ok: ['green', 'text-green'], warning: ['amber', 'text-amber'], critical: ['red', 'text-red'], unknown: ['gray', 'text-ink-2'], not_configured: ['amber', 'text-amber'] } as const;

export function SystemHealthCard({ items }: { items: HostHealthItem[] }) {
  return (
    <Card icon={ShieldCheck} title={t('System Health')} href="/systems">
      <ul className="mt-[0.5rem] flex flex-1 flex-col justify-around pb-[0.5rem]">
        {items.map((h) => {
          const Icon = ICON[h.key];
          const [dot, text] = TONE[h.state];
          return (
            <li key={h.key} className="grid grid-cols-[1.6rem_minmax(0,1fr)_auto] items-center text-[0.76rem]">
              <Icon className="h-[0.95rem] w-[0.95rem] text-brand-2" strokeWidth={1.8} />
              <span className="truncate text-ink">{h.label}</span>
              <span className={`flex items-center gap-[0.4rem] ${text}`}>
                {h.state === 'not_configured' ? <AlertCircle className="h-[0.85rem] w-[0.85rem] fill-amber text-[#1a1200]" /> : <Dot tone={dot} />} {h.value}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
