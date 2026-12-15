// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Maximize2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Btn } from '../../../components/btn';
import { useServiceLogs } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Logs tab: the last lines from the journal or syslog, newest at the bottom. */
export function LogsTab({ name, onOpen }: { name: string; onOpen: () => void }) {
  const logs = useServiceLogs(name, 100);
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [logs.data]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-[0.4rem]">
      <pre ref={ref} className="min-h-0 flex-1 overflow-auto rounded-[0.3rem] border border-line bg-[#040f22] p-[0.5rem] font-mono text-[0.62rem] leading-[0.92rem] whitespace-pre-wrap text-ink">
        {logs.isLoading ? 'Loading…' : logs.error ? logs.error.message : logs.data?.lines.length ? logs.data.lines.join('\n') : 'No log lines for this service.'}
      </pre>
      <div className="flex shrink-0 items-center gap-[0.5rem]">
        <span className="min-w-0 flex-1 truncate text-[0.66rem] text-ink-2" title={logs.data?.source}>
          {logs.data ? t('Source: {source}', { source: logs.data.source }) : ''}
        </span>
        <Btn size="xs" onClick={onOpen} icon={<Maximize2 className="h-[0.75rem] w-[0.75rem]" />}>
          {t('More Lines')}
        </Btn>
      </div>
    </div>
  );
}
