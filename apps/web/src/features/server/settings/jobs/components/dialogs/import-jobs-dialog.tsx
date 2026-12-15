// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Upload } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { TextArea } from '@/components/form/fields';
import { Btn } from '@/features/server/settings/components/btn';
import { useImportJobs } from '../../api/actions/use-import-jobs';
import { t } from '@/lib/i18n';

/** Paste or upload this page's JSON export, or crontab lines. */
export function ImportJobsDialog({ onDone, onClose }: { onDone: (n: number) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const imp = useImportJobs();
  return (
    <Dialog
      title={t('Import Jobs')}
      subtitle={t('A JSON file exported from this page, or crontab lines (m h dom mon dow command). Imported jobs run as root.')}
      width="42rem"
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[24rem] truncate text-[0.78rem] text-red">{error}</p>}
          <label className="mr-auto flex h-[2.2rem] cursor-pointer items-center gap-[0.5rem] rounded-[0.35rem] border border-line-strong bg-[#071d39] px-[0.9rem] text-[0.8rem] text-ink hover:border-brand/60">
            <Upload className="h-[0.95rem] w-[0.95rem]" /> {t('Choose file')}
            <input type="file" accept=".json,.txt,.cron,text/plain,application/json" className="sr-only" onChange={(e) => void e.target.files?.[0]?.text().then(setText)} />
          </label>
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="primary"
            size="md"
            disabled={!text.trim() || imp.isPending}
            onClick={async () => {
              setError(undefined);
              try {
                const r = await imp.mutateAsync({ text });
                onDone(r.imported);
                onClose();
              } catch (e) {
                if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
              }
            }}
          >
            {imp.isPending ? t('Importing…') : t('Import')}
          </Btn>
        </>
      }
    >
      <TextArea value={text} onChange={(e) => setText(e.target.value)} placeholder={'0 2 * * * /usr/local/bin/backup-system.sh\n*/15 * * * * /usr/local/bin/health-check.sh'} className="h-[16rem] font-mono text-[0.78rem]" data-autofocus />
    </Dialog>
  );
}
