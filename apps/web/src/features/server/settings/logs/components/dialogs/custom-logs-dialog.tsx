// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { LogSource } from '@servix/types';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { Btn } from '@/features/server/settings/components/btn';
import { useAddLogFile } from '../../api/actions/use-add-log-file';
import { useRemoveLogFile } from '../../api/actions/use-remove-log-file';
import { t } from '@/lib/i18n';

/** Add a log file anywhere under the allowed folders; remove ones added before. */
export function CustomLogsDialog({ custom, canManage, onAdded, onClose }: { custom: LogSource[]; canManage: boolean; onAdded: (s: LogSource) => void; onClose: () => void }) {
  const [path, setPath] = useState('');
  const [error, setError] = useState<string>();
  const add = useAddLogFile();
  const remove = useRemoveLogFile();
  return (
    <Dialog
      title={t('Custom Logs')}
      subtitle={t("Follow application log files that are not in /var/log's usual places.")}
      width="36rem"
      onClose={onClose}
      footer={
        <>
          <Btn size="md" onClick={onClose}>
            {t('Close')}
          </Btn>
          <Btn
            variant="primary"
            size="md"
            disabled={!canManage || !path.trim().startsWith('/') || add.isPending}
            onClick={async () => {
              setError(undefined);
              try {
                const s = await add.mutateAsync({ path: path.trim() });
                onAdded(s);
                onClose();
              } catch (e) {
                if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
              }
            }}
          >
            {add.isPending ? t('Adding…') : t('Add Log File')}
          </Btn>
        </>
      }
    >
      <Field label={t('Log file path')} error={error} hint={t('Under /var/log, /opt, /srv, /home, /mnt, /usr/local or /tmp.')}>
        <TextInput value={path} onChange={(e) => setPath(e.target.value)} placeholder={t('/opt/myapp/logs/app.log')} data-autofocus />
      </Field>
      {custom.length > 0 && (
        <ul className="mt-[0.9rem] divide-y divide-line-soft rounded-[0.4rem] border border-line-strong">
          {custom.map((s) => (
            <li key={s.id} className="flex items-center gap-[0.6rem] px-[0.7rem] py-[0.4rem] text-[0.8rem] text-ink">
              <span className="min-w-0 flex-1 truncate">{s.path}</span>
              <Btn size="xs" variant="ghost" aria-label={t('Remove {path}', { path: s.path })} disabled={!canManage} onClick={() => void remove.mutateAsync({ path: s.path! })} icon={<Trash2 className="h-[0.85rem] w-[0.85rem] text-red" />} />
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
