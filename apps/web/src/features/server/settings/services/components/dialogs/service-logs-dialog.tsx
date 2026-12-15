// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { TextViewerDialog } from '../../../components/text-viewer-dialog';
import { useServiceLogs } from '../../api/queries';
import { t } from '@/lib/i18n';

/** The last 1000 log lines of one service, with Copy and Download. */
export function ServiceLogsDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const logs = useServiceLogs(name, 1000);
  return <TextViewerDialog title={t('{name} logs', { name })} subtitle={logs.data ? t('Last {length} lines · {source}', { length: logs.data.lines.length, source: logs.data.source }) : undefined} text={logs.data ? logs.data.lines.join('\n') || t('No log lines for this service.') : undefined} loading={logs.isLoading} error={logs.error?.message} fileName={`${name}-logs.txt`} onClose={onClose} />;
}
