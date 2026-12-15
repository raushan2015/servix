// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { TextViewerDialog } from '../../../components/text-viewer-dialog';
import { useConfigFile } from '../../../config-files/api/queries';

/** Read-only sshd_config (View File). */
export function ViewSshdConfigDialog({ path, onClose }: { path: string; onClose: () => void }) {
  const f = useConfigFile(path);
  return <TextViewerDialog title={path} text={f.data?.content} loading={f.isLoading} error={f.error?.message} fileName="sshd_config" onClose={onClose} />;
}
