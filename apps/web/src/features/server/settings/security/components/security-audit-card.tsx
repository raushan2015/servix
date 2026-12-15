// Author: RAUSHAN KUMAR CHAUDHARY
import type { SecurityCheck } from '@servix/types';
import { ClipboardCheck } from 'lucide-react';
import { StatusDot } from '../../components/status-dot';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

const TONE = { good: 'green', warn: 'amber', bad: 'red' } as const;

/** Security Audit: one line per area, "View" jumps to where it is fixed. */
export function SecurityAuditCard({ checks, onView }: { checks: SecurityCheck[]; onView: (c: SecurityCheck) => void }) {
  return (
    <Panel icon={ClipboardCheck} title={t('Security Audit')} subtitle={t('Check system security status and recommendations.')} tight>
      <div className="flex flex-1 flex-col justify-around px-[0.7rem] pt-[0.35rem] pb-[0.5rem]">
        {checks.map((c) => (
          <div key={c.id} className="grid grid-cols-[minmax(0,1fr)_6.2rem_2.9rem] items-center text-[0.72rem] text-ink" title={c.detail}>
            <StatusDot tone={TONE[c.status]} className="min-w-0 truncate text-ink">
              <span className="truncate text-ink">{c.label}</span>
            </StatusDot>
            <StatusDot tone={TONE[c.status]} className="truncate">
              {c.value}
            </StatusDot>
            <button type="button" onClick={() => onView(c)} className="h-[1.35rem] rounded-[0.25rem] border border-line-strong bg-[#071d39] text-[0.66rem] text-white hover:border-brand/60">
              {t('View')}
            </button>
          </div>
        ))}
      </div>
    </Panel>
  );
}
