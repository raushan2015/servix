// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConfigFile } from '@servix/types';
import { FileCode, RotateCcw, Save, X } from 'lucide-react';
import { useState } from 'react';
import { CodeEditor } from '@/features/server-files/components/editor/code-editor';
import { t } from '@/lib/i18n';

type Lang = Parameters<typeof CodeEditor>[0]['lang'];

function language(filename: string): Lang {
  const ext = filename.includes('.') ? filename.split('.').pop()! : '';
  const map: Record<string, string> = { json: 'json', js: 'javascript', ts: 'typescript', yaml: 'yaml', yml: 'yaml', md: 'markdown', html: 'html', css: 'css', py: 'python' };
  return (map[ext] ?? 'plain') as Lang;
}

/** The open file in a real editor. `revision` changes whenever the text must be reloaded (open, save, discard, upload). */
export function CodeEditorPanel({ file, text, revision, dirty, busy, canManage, onChange, onClose, onSave, onDiscard }: { file: ConfigFile | null; text: string; revision: number; dirty: boolean; busy: boolean; canManage: boolean; onChange: (text: string) => void; onClose: () => void; onSave: () => void; onDiscard: () => void }) {
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [readOnly, setReadOnly] = useState(false);

  if (!file) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-line bg-[#020a14] text-ink-3 max-lg:min-h-[10rem] max-lg:flex-none max-lg:py-6">
        <FileCode className="mb-4 h-12 w-12 opacity-50" />
        <p>{t('Select a configuration file from the explorer to edit')}</p>
      </div>
    );
  }

  const filename = file.path.split('/').pop() || '';
  const lang = language(filename);
  const locked = readOnly || !canManage;

  return (
    <div
      className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-line bg-[#020a14] shadow-lg max-lg:h-[32rem] max-lg:flex-none"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (dirty && !busy && canManage) onSave();
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel p-2">
        <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1">
          <div className="flex min-w-0 flex-nowrap items-center gap-2 rounded border border-line bg-black/40 px-3 py-1">
            <FileCode className="h-3.5 w-3.5 text-brand" />
            <span className="truncate text-sm text-white">
              {filename}
              {dirty && <span className="ml-1 text-amber" title={t('Unsaved changes')}>●</span>}
            </span>
            <button type="button" aria-label={t('Close file')} onClick={onClose} className="ml-2 rounded p-0.5 text-ink-3 hover:text-white">
              <X className="h-3 w-3" />
            </button>
          </div>
          <div className="max-w-[250px] truncate px-3 font-mono text-xs text-ink-3">{file.path}</div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-2">
          <select aria-label={t('Editing mode')} value={locked ? 'ro' : 'rw'} disabled={!canManage} onChange={(e) => setReadOnly(e.target.value === 'ro')} className="rounded border border-line-strong bg-black px-2 py-1 text-xs text-white focus:border-brand focus:outline-none">
            <option value="rw">{t('Read/Write')}</option>
            <option value="ro">{t('Read-Only')}</option>
          </select>
          <button type="button" disabled={!dirty || busy || !canManage} onClick={onSave} className="flex items-center gap-1.5 rounded bg-brand px-3 py-1.5 text-xs font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-40">
            <Save className="h-3.5 w-3.5" /> {busy ? t('Saving…') : t('Save')}
          </button>
          <button type="button" disabled={!dirty || busy} onClick={onDiscard} className="flex items-center gap-1.5 rounded border border-line-strong px-3 py-1.5 text-xs font-medium text-ink-1 transition-colors hover:bg-white/5 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">
            <RotateCcw className="h-3.5 w-3.5" /> {t('Discard')}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        <CodeEditor key={`${file.path}#${revision}`} initial={text} lang={lang} fontSize={13} readOnly={locked} onChange={onChange} onCursor={(l, c) => setCursor({ line: l, col: c })} />
      </div>

      <div className="flex items-center justify-between border-t border-line bg-panel p-2 font-mono text-[11px] text-ink-3">
        <div className="flex items-center gap-4">
          <span>
            {t('Line {line}, Column {col}', { line: cursor.line, col: cursor.col })}
          </span>
          <span>{t('{length} lines', { length: text.split('\n').length })}</span>
          <span>{t('UTF-8')}</span>
        </div>
        <div>{lang === 'plain' ? 'text' : lang}</div>
      </div>
    </div>
  );
}
