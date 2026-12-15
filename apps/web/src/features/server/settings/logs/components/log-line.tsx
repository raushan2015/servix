// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogEntry } from '@servix/types';
import { LEVEL, logStamp } from '../logs-format';

/** One row of the Log Viewer: number, time, service[pid]:, level word, message. */
export function LogLine({ n, e, selected, timestamps, highlight, onSelect }: { n: number; e: LogEntry; selected: boolean; timestamps: boolean; highlight: boolean; onSelect: () => void }) {
  const lvl = LEVEL[e.level];
  const bad = e.level === 'error' || e.level === 'critical';
  const warn = e.level === 'warning';
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`grid w-full grid-cols-[2.2rem_auto_minmax(0,1fr)] max-lg:grid-cols-[2.2rem_minmax(0,1fr)] items-baseline gap-x-[0.9rem] pr-[0.6rem] text-left font-mono text-[0.76rem] leading-[1.28rem] ${selected ? 'bg-[#3a0f1c] outline outline-1 outline-red/40' : highlight && bad ? 'bg-red/10' : 'hover:bg-white/[0.03]'}`}
    >
      <span className="bg-[#0a1a30] pr-[0.5rem] text-right text-ink-2 select-none">{n}</span>
      <span className="whitespace-nowrap text-ink">{timestamps ? logStamp(e.at) : ''}</span>
      <span className="truncate max-lg:col-start-2 max-lg:pb-[0.25rem] max-lg:break-words max-lg:whitespace-normal" title={e.raw}>
        <span className="text-[#4aa8ff]">
          {e.service}
          {e.pid ? `[${e.pid}]` : ''}:
        </span>{' '}
        <span className={`${lvl.text} inline-block min-w-[3.4rem] px-[0.3rem] text-center`}>{lvl.word}</span> <span className={highlight && (bad || warn) ? lvl.text : 'text-ink'}>{e.message}</span>
      </span>
    </button>
  );
}
