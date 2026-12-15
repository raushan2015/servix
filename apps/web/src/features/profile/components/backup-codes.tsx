// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Copy, Download } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';

/** One-time backup codes: shown once, to copy or download. */
export function BackupCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = `Servix — backup codes\nEach code signs you in once if you lose your authenticator.\n\n${codes.join('\n')}\n`;
  return (
    <div>
      <p className="text-[0.82rem] text-ink-2">{t('Save these somewhere safe. Each code works once; they are not shown again.')}</p>
      <ul className="mt-[0.7rem] grid grid-cols-2 gap-[0.4rem] rounded-[0.45rem] border border-line bg-[#020a14] p-[0.8rem] font-mono text-[0.9rem] text-ink">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="mt-[0.7rem] flex gap-[0.5rem]">
        <button type="button" onClick={() => void navigator.clipboard.writeText(codes.join('\n')).then(() => setCopied(true))} className="flex h-[2.1rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong px-[0.8rem] text-[0.8rem] text-ink hover:border-brand/60">
          <Copy className="h-[0.9rem] w-[0.9rem]" /> {copied ? t('Copied') : t('Copy')}
        </button>
        <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`} download="servix-backup-codes.txt" className="flex h-[2.1rem] items-center gap-[0.4rem] rounded-[0.4rem] border border-line-strong px-[0.8rem] text-[0.8rem] text-ink hover:border-brand/60">
          <Download className="h-[0.9rem] w-[0.9rem]" /> {t('Download')}
        </a>
      </div>
    </div>
  );
}
