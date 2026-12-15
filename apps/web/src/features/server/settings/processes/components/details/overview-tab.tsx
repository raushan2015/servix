// Author: RAUSHAN KUMAR CHAUDHARY
import type { ProcessDetail } from '@servix/types';
import { StatusDot } from '@/features/server/settings/components/status-dot';
import { dateTime, memSize, relative } from '@/features/server/settings/settings-format';
import { ProcessIcon } from '../process-icon';
import { t } from '@/lib/i18n';

const STATE: Record<string, [string, 'green' | 'amber' | 'red' | 'gray']> = { R: ['Running', 'green'], S: ['Running', 'green'], D: ['Waiting on I/O', 'amber'], I: ['Idle', 'gray'], T: ['Stopped', 'amber'], t: ['Traced', 'amber'], Z: ['Zombie', 'red'] };

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7.6rem_minmax(0,1fr)] text-[0.76rem] leading-[1.28rem]">
      <span className="text-ink">{k}</span>
      <span className="truncate text-ink">{children}</span>
    </div>
  );
}

/** Name, description and the facts about one process. */
export function OverviewTab({ p, cores, memTotal, onSelect }: { p: ProcessDetail; cores: number; memTotal: number; onSelect: (pid: number) => void }) {
  const [label, tone] = STATE[p.state] ?? ['Unknown', 'gray'];
  return (
    <>
      <div className="flex items-center gap-[0.9rem] border-b border-line-soft pb-[0.45rem]">
        <ProcessIcon name={p.name} kernel={p.kernelThread} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[1rem] font-semibold text-white">{p.name}</p>
          <p className="truncate text-[0.78rem] text-ink">{p.description ?? (p.kernelThread ? t('Kernel thread') : (p.exe ?? ''))}</p>
        </div>
        <StatusDot tone={tone} className="self-start pt-[0.2rem] text-[0.8rem]">
          {label}
        </StatusDot>
      </div>
      <div className="mt-[0.4rem]">
        <Row k="PID">{p.pid}</Row>
        <Row k="User">
          {t('{user} (UID {uid})', { user: p.user, uid: p.uid })}
        </Row>
        <Row k="Parent PID">
          {p.ppid}{' '}
          {p.parentName && (
            <button type="button" onClick={() => onSelect(p.ppid)} className="text-link hover:underline">
              ({p.parentName})
            </button>
          )}
        </Row>
        <Row k="Start Time">
          {dateTime(p.startedAt)} ({relative(p.startedAt)})
        </Row>
        <Row k="CPU Usage">
          {p.cpuPct.toFixed(1)}% ({(p.cpuPct / 100).toFixed(2)} {t('cores')}{cores ? ` of ${cores}` : ''})
        </Row>
        <Row k="Memory Usage">
          {memSize(p.rss)} ({memTotal ? ((p.rss / memTotal) * 100).toFixed(1) : p.memPct}%)
        </Row>
        <Row k="Virtual Memory">{memSize(p.vsz)}</Row>
        <Row k="Open Files">{p.openFiles}</Row>
        <Row k="Threads">{p.threads}</Row>
        <Row k="Command">
          <span title={p.command}>{p.command}</span>
        </Row>
        <Row k="Working Directory">{p.cwd ?? '—'}</Row>
        <Row k="Executable">{p.exe ?? '—'}</Row>
      </div>
    </>
  );
}
