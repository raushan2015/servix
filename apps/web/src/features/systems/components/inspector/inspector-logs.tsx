// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServiceDetail } from '@servix/types';
import { t } from '@/lib/i18n';

const tone = (status: number) => (status >= 500 ? 'text-red' : status >= 400 ? 'text-amber' : 'text-green');

/** Last 50 requests (Control Plane API). Paths only — no query strings or bodies. */
export function InspectorLogs({ s }: { s: ServiceDetail }) {
  if (!s.logs.length) return <p className="rounded-[0.45rem] border border-line bg-panel-2/50 p-[0.6rem] text-[0.72rem] text-muted">{t('No logs are collected for this service yet.')}</p>;
  return (
    <ol className="scrollbar-thin max-h-[19.5rem] overflow-y-auto rounded-[0.45rem] border border-line bg-[#020b18] p-[0.4rem] font-mono text-[0.62rem] leading-[1.05rem]">
      {s.logs.map((l, i) => (
        <li key={`${l.at}-${i}`} className="flex gap-[0.4rem] whitespace-nowrap">
          <span className="text-muted">{l.at.slice(11, 19)}</span>
          <span className={tone(l.status)}>{l.status}</span>
          <span className="text-ink-2">{l.method}</span>
          <span className="min-w-0 flex-1 truncate text-ink">{l.path}</span>
          <span className="text-muted">{t('{ms}ms', { ms: l.ms })}</span>
        </li>
      ))}
    </ol>
  );
}
