// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { downloadText } from '../settings-format';
import { Btn } from './btn';
import { t } from '@/lib/i18n';

/** Read-only text (kernel config, boot log, job output) with Copy and Download. */
export function TextViewerDialog({ title, subtitle, text, loading, error, fileName, onClose }: { title: string; subtitle?: string; text?: string; loading?: boolean; error?: string; fileName: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Dialog
      title={title}
      subtitle={subtitle}
      width="54rem"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-[0.5rem]">
          <Btn
            disabled={!text}
            icon={copied ? <Check className="h-[0.9rem] w-[0.9rem] text-green" /> : <Copy className="h-[0.9rem] w-[0.9rem]" />}
            onClick={() => {
              void navigator.clipboard?.writeText(text ?? '');
              setCopied(true);
            }}
          >
            {t('Copy')}
          </Btn>
          <Btn disabled={!text} icon={<Download className="h-[0.9rem] w-[0.9rem]" />} onClick={() => downloadText(fileName, text ?? '')}>
            {t('Download')}
          </Btn>
          <Btn variant="primary" onClick={onClose}>
            {t('Close')}
          </Btn>
        </div>
      }
    >
      <pre className="scrollbar-thin h-[28rem] overflow-auto rounded-[0.4rem] border border-line bg-[#020b18] p-[0.8rem] font-mono text-[0.74rem] leading-[1.15rem] whitespace-pre-wrap text-ink">
        {loading ? 'Loading…' : error ? <span className="text-red">{error}</span> : text || '(empty)'}
      </pre>
    </Dialog>
  );
}
