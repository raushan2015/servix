// Author: RAUSHAN KUMAR CHAUDHARY
import { Cpu } from 'lucide-react';
import { Panel } from '@/features/server/settings/components/panel';
import { UsageBars } from './usage-bars';
import { t } from '@/lib/i18n';

export function CpuByProcessCard({ rows }: { rows: { name: string; value: number }[] }) {
  return (
    <Panel icon={Cpu} title={t('CPU Usage by Process')} subtitle={t('Top processes by CPU usage.')} compact>
      <UsageBars rows={rows} max={Math.max(1, ...rows.map((r) => r.value)) * 1.8} color="linear-gradient(90deg,#1e6bff,#2fa0ff)" format={(v) => `${v.toFixed(1)}%`} />
    </Panel>
  );
}
