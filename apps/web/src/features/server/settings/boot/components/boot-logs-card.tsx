// Author: RAUSHAN KUMAR CHAUDHARY
import { FileText } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

/** First lines of this boot, and View Full Boot Logs. */
export function BootLogsCard({ lines, onViewAll }: { lines?: string[]; onViewAll: () => void }) {
  return (
    <Panel icon={FileText} title={t('Boot Logs')} subtitle={t('View system boot and kernel logs.')} compact className="relative [grid-area:logs]">
      <div className="mx-[0.6rem] mt-[0.4rem] mb-[0.55rem] min-h-0 flex-1 overflow-hidden rounded-[0.35rem] border border-line-soft bg-[#030c19] px-[0.55rem] py-[0.3rem] font-mono text-[0.62rem] leading-[0.95rem] text-ink">
        {lines ? lines.slice(0, 4).map((l, i) => <p key={i} className="truncate">{l}</p>) : <p className="text-ink-2">{t('Reading…')}</p>}
      </div>
      <Btn size="xs" className="absolute right-[1.2rem] bottom-[0.1rem] !h-[1.5rem]" onClick={onViewAll}>
        {t('View Full Boot Logs')}
      </Btn>
    </Panel>
  );
}
