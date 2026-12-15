// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LogEntry } from '@servix/types';
import { Check, Copy, FileText, X } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { dateTime } from '@/features/server/settings/settings-format';
import { LEVEL, logStamp } from '../logs-format';
import { t } from '@/lib/i18n';

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.6rem_minmax(0,1fr)] text-[0.76rem] leading-[1.18rem]">
      <span className="text-ink">{k}</span>
      <span className="min-w-0 truncate text-ink">{children}</span>
    </div>
  );
}

/** Fields of the selected entry and the raw line (Copy). */
export function LogDetailsCard({ e, onClose }: { e: LogEntry | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const bad = e && (e.level === 'error' || e.level === 'critical');
  return (
    <div className="flex min-h-0 flex-col gap-[0.35rem]">
      <Panel
        icon={FileText}
        title={t('Log Details')}
        subtitle={t('Detailed information about the selected log entry.')}
        className="min-h-0 flex-1"
        actions={
          e && (
            <button type="button" aria-label={t('Close details')} onClick={onClose} className="text-ink hover:text-white">
              <X className="h-[1.1rem] w-[1.1rem]" />
            </button>
          )
        }
      >
        <div className="scrollbar-thin mx-[0.8rem] mt-[0.35rem] mb-[0.4rem] min-h-0 flex-1 overflow-y-auto">
          {!e ? (
            <p className="text-[0.78rem] text-ink-2">{t('Select a line in the Log Viewer.')}</p>
          ) : (
            <>
              <Row k="Timestamp">{dateTime(e.at)}</Row>
              <Row k="Hostname">{e.host ?? '—'}</Row>
              <Row k="Service">{e.unit ?? e.service}</Row>
              <Row k="Process ID">{e.pid ?? '—'}</Row>
              <Row k="Log Level">
                <span className={`inline-flex h-[1.3rem] items-center rounded-[0.3rem] border px-[0.4rem] text-[0.7rem] ${LEVEL[e.level].badge}`}>{LEVEL[e.level].word === 'WARN' ? 'WARNING' : LEVEL[e.level].word === 'CRIT' ? 'CRITICAL' : LEVEL[e.level].word}</span>
              </Row>
              <Row k="Source">{e.origin ?? '—'}</Row>
              <div className="grid grid-cols-[6.6rem_minmax(0,1fr)] text-[0.76rem] leading-[1.18rem]">
                <span className="text-ink">{t('Message')}</span>
                <span className={`line-clamp-2 font-mono text-[0.72rem] break-words ${bad ? 'text-[#ff4d5e]' : 'text-ink'}`} title={e.message}>
                  {e.message}
                </span>
              </div>
            </>
          )}
        </div>
      </Panel>
      <section className="shrink-0 rounded-card border border-line bg-panel px-[0.8rem] pt-[0.4rem] pb-[0.5rem]">
        <div className="flex items-center justify-between">
          <h3 className="text-[0.86rem] font-semibold text-white">{t('Raw Log Entry')}</h3>
          <Btn
            size="sm"
            disabled={!e}
            onClick={() => {
              void navigator.clipboard?.writeText(e?.raw ?? '');
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            icon={copied ? <Check className="h-[0.85rem] w-[0.85rem] text-green" /> : <Copy className="h-[0.85rem] w-[0.85rem]" />}
          >
            {t('Copy')}
          </Btn>
        </div>
        <pre className="scrollbar-thin mt-[0.3rem] h-[3.1rem] overflow-auto rounded-[0.35rem] bg-[#030c19] px-[0.6rem] py-[0.4rem] font-mono text-[0.72rem] leading-[1.05rem] whitespace-pre-wrap text-ink">
          {e ? (
            <>
              {logStamp(e.at)} {e.host ?? ''} {e.service}
              {e.pid ? `[${e.pid}]` : ''}:{'\n'}
              <span className={bad ? 'text-[#ff4d5e]' : ''}>{e.message}</span>
            </>
          ) : (
            ''
          )}
        </pre>
      </section>
    </div>
  );
}
