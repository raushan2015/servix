// Author: RAUSHAN KUMAR CHAUDHARY
import { MemoryStick } from 'lucide-react';
import { Panel } from '@/features/server/settings/components/panel';
import { memSize } from '@/features/server/settings/settings-format';
import { UsageBars } from './usage-bars';
import { t } from '@/lib/i18n';

export function MemoryByProcessCard({ rows }: { rows: { name: string; value: number }[] }) {
  return (
    <Panel icon={MemoryStick} title={t('Memory Usage by Process')} subtitle={t('Top processes by memory usage.')} compact>
      <UsageBars rows={rows} max={Math.max(1, ...rows.map((r) => r.value)) * 1.3} color="linear-gradient(90deg,#8b5cf6,#b07cff)" format={memSize} />
    </Panel>
  );
}
