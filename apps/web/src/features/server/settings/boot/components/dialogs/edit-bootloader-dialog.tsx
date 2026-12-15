// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Save } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { useWriteBootloaderConfig } from '../../api/actions/use-write-bootloader-config';
import { t } from '@/lib/i18n';

/** Edit the whole bootloader file. GRUB files are syntax-checked and the menu regenerated; a failure restores the old file. */
export function EditBootloaderDialog({ path, content, regenerates, onClose, onSaved }: { path: string; content: string; regenerates: boolean; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(content);
  const [error, setError] = useState<string>();
  const write = useWriteBootloaderConfig();
  return (
    <Dialog
      title={t('Edit Configuration')}
      subtitle={`${path}${regenerates ? ' — saved, checked, then the boot menu is regenerated.' : ''}`}
      width="52rem"
      onClose={onClose}
      footer={
        <>
          {error && <p className="mr-auto max-w-[30rem] truncate text-[0.78rem] text-red">{error}</p>}
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="primary"
            size="md"
            disabled={write.isPending || text === content || !text.trim()}
            icon={<Save className="h-[0.95rem] w-[0.95rem]" />}
            onClick={async () => {
              setError(undefined);
              try {
                await write.mutateAsync({ content: text });
                onSaved();
                onClose();
              } catch (e) {
                if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
              }
            }}
          >
            {write.isPending ? t('Saving…') : t('Save')}
          </Btn>
        </>
      }
    >
      <textarea value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label={path} className="scrollbar-thin h-[26rem] w-full resize-none rounded-[0.4rem] border border-line-strong bg-[#030c19] p-[0.8rem] font-mono text-[0.76rem] leading-[1.15rem] text-ink outline-none focus:border-brand" />
    </Dialog>
  );
}
