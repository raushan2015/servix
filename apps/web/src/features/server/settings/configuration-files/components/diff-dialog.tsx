// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useQuery } from '@tanstack/react-query';
import { Dialog } from '@/components/form/dialog';
import { useServerApi } from '@/lib/use-server-api';
import { Btn } from '../../components/btn';
import { lineDiff } from './line-diff';
import { t } from '@/lib/i18n';

/** What changed: the saved file against your unsaved edits, or the kept previous version against the saved file. */
export function DiffDialog({ path, saved, draft, onClose }: { path: string; saved: string; draft: string; onClose: () => void }) {
  const { activeId, api: serverApi, key } = useServerApi();
  const unsaved = draft !== saved;
  const backup = useQuery({
    queryKey: key(['server', 'config-files', 'backup', path]),
    queryFn: () => serverApi<{ content: string; modifiedAt: string | null }>(`/server/config-files/backup?path=${encodeURIComponent(path)}`),
    enabled: !!activeId && !unsaved,
    retry: false,
    gcTime: 0,
  });
  const before = unsaved ? saved : backup.data?.content;
  const after = unsaved ? draft : saved;
  const rows = before == null ? [] : lineDiff(before, after);
  const changed = rows.filter((r) => r.kind !== 'same').length;
  return (
    <Dialog
      title={t('Changes in {v1}', { v1: path.split('/').pop() })}
      subtitle={unsaved ? t('Saved file → your unsaved edits') : backup.data ? t('Previous version{v1} → current file', { v1: backup.data.modifiedAt ? ` (${new Date(backup.data.modifiedAt).toLocaleString()})` : '' }) : t('Previous version → current file')}
      width="56rem"
      onClose={onClose}
      footer={<Btn size="md" onClick={onClose}>{t('Close')}</Btn>}
    >
      {!unsaved && backup.isLoading && <p className="text-[0.82rem] text-ink-2">{t('Loading the previous version…')}</p>}
      {!unsaved && backup.error && <p className="text-[0.82rem] text-ink-2">{t('{message}. A copy is kept the first time you save or back up this file.', { message: backup.error.message })}</p>}
      {before != null && !changed && <p className="text-[0.82rem] text-ink-2">{t('No differences.')}</p>}
      {before != null && changed > 0 && (
        <pre className="scrollbar-thin max-h-[30rem] overflow-auto rounded-[0.4rem] border border-line bg-[#020b18] py-[0.5rem] font-mono text-[0.72rem] leading-[1.1rem]">
          {rows.map((r, i) => (
            <div key={i} className={r.kind === 'add' ? 'bg-green/10 text-green' : r.kind === 'del' ? 'bg-red/10 text-red' : 'text-ink-2'}>
              <span className="inline-block w-[1.6rem] text-center select-none">{r.kind === 'add' ? '+' : r.kind === 'del' ? '-' : ' '}</span>
              {r.text || ' '}
            </div>
          ))}
        </pre>
      )}
    </Dialog>
  );
}
