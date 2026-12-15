// Author: RAUSHAN KUMAR CHAUDHARY
/** Samba daemon log (journal or log.smbd), newest at the bottom. */
export function LogsTab({ lines, loading }: { lines: string[]; loading: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col px-[0.95rem] pb-[0.8rem]">
      <pre className="scrollbar-thin min-h-0 flex-1 overflow-auto rounded-[0.45rem] border border-line bg-[#050d18] p-[0.8rem] font-mono text-[0.74rem] leading-[1.15rem] whitespace-pre-wrap text-ink">{loading && !lines.length ? 'Loading…' : lines.join('\n') || 'The log is empty.'}</pre>
    </div>
  );
}
