// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { TextViewerDialog } from '../../../components/text-viewer-dialog';
import { useFail2banReport } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Fail2ban's own status report for the SSH jail. */
export function Fail2banReportDialog({ onClose }: { onClose: () => void }) {
  const r = useFail2banReport(true);
  return <TextViewerDialog title={t('Fail2ban Status')} subtitle={t('fail2ban-client status sshd')} text={r.data?.text} loading={r.isLoading} error={r.error?.message} fileName="fail2ban-status.txt" onClose={onClose} />;
}
