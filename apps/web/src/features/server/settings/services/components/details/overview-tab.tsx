// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostServiceDetail } from '@servix/types';
import { ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { StatusDot } from '../../../components/status-dot';
import { ago, bytes, STARTUP, STARTUP_LONG, STATE } from '../../services-format';
import { t } from '@/lib/i18n';

const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

/** man:sshd(8) → an online man page; http(s) links as they are. */
function docHref(d: string): string | null {
  if (/^https?:\/\//.test(d)) return d;
  const m = /^man:([^()]+)\((\d)\)$/.exec(d);
  return m ? `https://man7.org/linux/man-pages/man${m[2]}/${m[1]}.${m[2]}.html` : null;
}

/** Overview tab: state, startup, PID, memory, CPU, tasks, unit file, docs. */
export function OverviewTab({ d }: { d: HostServiceDetail }) {
  const bin = d.mainName ?? d.execStart?.split(/\s+/)[0]?.split('/').pop();
  const doc = d.docs[0];
  const href = doc ? docHref(doc) : null;
  const rows: [string, ReactNode][] = [
    ['Description', d.description || '-'],
    ['Status', <StatusDot key="s" tone={STATE[d.state][1]}>{STATE[d.state][0]}{d.sub && d.sub !== d.state && d.sub !== 'dead' ? ` (${d.sub})` : ''}</StatusDot>],
    ['Startup Type', <StatusDot key="t" tone={STARTUP[d.startup][1]}>{STARTUP_LONG[d.startup]}</StatusDot>],
    ['Active Since', d.activeSince ? `${when(d.activeSince)} (${ago(d.activeSince)})` : '-'],
    ['Main Process', d.mainPid ? `${d.mainPid}${bin ? ` (${bin})` : ''}` : '-'],
    ['Memory Usage', d.memoryBytes != null ? bytes(d.memoryBytes) : '-'],
    ['CPU Usage', d.cpuPct != null ? `${d.cpuPct}%` : '-'],
    ['Tasks', d.tasks ?? '-'],
    ['Service File', d.file ?? '-'],
    [
      'Documentation',
      doc ? (
        <span key="d" className="flex items-center gap-[0.5rem]">
          <span className="truncate">{doc}</span>
          {href && (
            <a href={href} target="_blank" rel="noreferrer" aria-label={t('Open {doc}', { doc })} className="text-ink-2 hover:text-white">
              <ExternalLink className="h-[0.8rem] w-[0.8rem]" />
            </a>
          )}
        </span>
      ) : (
        '-'
      ),
    ],
  ];
  return (
    <dl className="grid min-h-0 flex-1 auto-rows-min grid-cols-[6.6rem_minmax(0,1fr)] gap-y-[0.2rem] overflow-y-auto text-[0.72rem]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink-2">{k}</dt>
          <dd className="min-w-0 truncate text-white" title={typeof v === 'string' ? v : undefined}>
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}
