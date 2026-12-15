// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServiceDetail } from '@servix/types';
import { latency, STATE, uptimeSince } from '../../systems-format';
import { t } from '@/lib/i18n';

const DEP: Record<string, [string, string, string]> = {
  connected: ['Connected', 'bg-green', 'text-green'],
  degraded: ['Degraded', 'bg-amber', 'text-amber'],
  disconnected: ['Not connected', 'bg-red', 'text-red'],
};

/** Status/version/endpoint/uptime/traffic + dependency list. */
export function InspectorOverview({ s, now }: { s: ServiceDetail; now: number }) {
  const st = STATE[s.status];
  const rows: [string, React.ReactNode][] = [
    [
      'Status',
      <span key="s" className={`inline-flex items-center gap-[0.35rem] rounded-[0.3rem] px-[0.35rem] ${st.text} ${s.status === 'online' ? 'bg-green/10' : s.status === 'warning' ? 'bg-amber/10' : 'bg-red/10'}`}>
        <span className={`h-[0.55rem] w-[0.55rem] rounded-full ${st.dot}`} /> {st.label}
      </span>,
    ],
    ['Version', s.version ?? '–'],
    ['Endpoint', s.endpoint ?? '–'],
    ['Uptime', s.status === 'offline' ? '–' : uptimeSince(s.startedAt, now)],
    ['Requests (24h)', s.requests24h == null ? 'Not measured' : s.requests24h.toLocaleString('en-US')],
    ['Avg. Latency', latency(s.avgLatencyMs)],
    ['Error Rate', s.errorRatePct == null ? '–' : `${s.errorRatePct}%`],
  ];
  return (
    <>
      <dl className="rounded-[0.45rem] border border-line bg-panel-2/50 px-[0.55rem] py-[0.35rem]">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center py-[0.16rem] text-[0.72rem]">
            <dt className="text-ink">{k}</dt>
            <dd className={`truncate ${k === 'Requests (24h)' && s.requests24h == null ? 'text-muted' : 'text-ink'}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-[0.5rem] rounded-[0.45rem] border border-line bg-panel-2/50 px-[0.55rem] py-[0.45rem]">
        <p className="text-[0.8rem] font-medium text-white">{t('Dependencies')}</p>
        <ul className="mt-[0.3rem]">
          {s.dependencies.map((d) => {
            const [label, dot, text] = DEP[d.status]!;
            return (
              <li key={d.name} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center py-[0.18rem] text-[0.72rem]">
                <span className="flex items-center gap-[0.55rem] text-ink">
                  <span className={`h-[0.6rem] w-[0.6rem] rounded-full ${dot}`} /> {d.name}
                </span>
                <span className={text}>{label}</span>
              </li>
            );
          })}
          {!s.dependencies.length && <li className="py-[0.2rem] text-[0.72rem] text-muted">{t('No upstream dependencies')}</li>}
        </ul>
      </div>
    </>
  );
}
