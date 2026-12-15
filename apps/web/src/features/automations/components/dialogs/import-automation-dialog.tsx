// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationLanguage } from '@servix/types';
import { ShieldAlert, Upload } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { t } from '@/lib/i18n';

export function ImportAutomationDialog({
  busy,
  onClose,
  onImport,
}: {
  busy: boolean;
  onClose: () => void;
  onImport: (payload: { format: 'auto' | 'json' | 'cron' | 'script'; filename?: string; text: string; language?: AutomationLanguage }) => void;
}) {
  const [format, setFormat] = useState<'auto' | 'json' | 'cron' | 'script'>('auto');
  const [filename, setFilename] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setError(t('File exceeds the 512 KB import limit.'));
      return;
    }
    setError(null);
    setFilename(file.name);
    setText(await file.text());
  };

  return (
    <Dialog
      title={t('Import Automations')}
      subtitle={t('Upload or paste a shell script (.sh, .bash), Servix JSON export, or crontab lines.')}
      width="38rem"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-[0.5rem]">
          <Btn variant="outline" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn
            variant="primary"
            disabled={busy || !text.trim()}
            icon={<Upload className="h-[0.8rem] w-[0.8rem]" />}
            onClick={() => onImport({ format, filename: filename || undefined, text })}
          >
            {busy ? t('Importing...') : t('Import as Disabled Draft')}
          </Btn>
        </div>
      }
    >
      <div className="space-y-[0.7rem] text-[0.76rem]">
        <div className="flex items-start gap-[0.45rem] rounded-[0.42rem] border border-amber/40 bg-amber/10 p-[0.6rem] text-[0.72rem] text-amber">
          <ShieldAlert className="mt-[0.1rem] h-[0.9rem] w-[0.9rem] shrink-0" />
          <span>
            {t('All imported scripts are created as disabled drafts running under an unprivileged account. Review the source code and execution policy before publishing.')}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
          <label className="flex items-center gap-[0.45rem]">
            <span className="text-muted">{t('Format')}</span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'auto' | 'json' | 'cron' | 'script')}
              className="h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.5rem] text-white"
            >
              <option value="auto">{t('Auto-detect')}</option>
              <option value="script">{t('Shell / Script file')}</option>
              <option value="json">{t('Servix JSON export')}</option>
              <option value="cron">{t('Crontab lines')}</option>
            </select>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-[0.4rem] rounded-[0.35rem] border border-line-strong bg-panel-2 px-[0.65rem] py-[0.34rem] text-[0.74rem] text-ink hover:border-brand/60">
            <Upload className="h-[0.8rem] w-[0.8rem]" />
            <span>{filename || t('Choose file...')}</span>
            <input type="file" accept=".sh,.bash,.py,.js,.mjs,.json,.cron,.txt" className="hidden" onChange={(e) => void onFile(e)} />
          </label>
        </div>

        <textarea
          rows={10}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'#!/usr/bin/env bash\n# Paste a script, JSON export, or crontab lines here...'}
          className="w-full rounded-[0.4rem] border border-line-strong bg-field p-[0.6rem] font-mono text-[0.74rem] text-white focus:border-brand focus:outline-none"
        />

        {error && <p className="text-[0.72rem] text-red">{error}</p>}
      </div>
    </Dialog>
  );
}
