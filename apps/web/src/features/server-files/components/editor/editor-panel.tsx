// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { FileContent } from '@servix/types';
import { ChevronDown, Expand, List, Plus, RefreshCw, Save, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Toggle } from '@/components/form/toggle';
import { ApiError } from '@/lib/api';
import { useWriteFile } from '../../api/actions/use-write-file';
import { bytes, LANG_LABEL, langOf, nameOf, type Lang } from '../../files-format';
import { CodeEditor } from './code-editor';
import { t as tr } from '@/lib/i18n';

export interface OpenFile {
  path: string;
  file: FileContent;
  text: string;
}

/** Tabs of open files + CodeMirror, with save (conflict-safe), auto-save and fullscreen. */
export function EditorPanel({
  tabs,
  active,
  onActivate,
  onClose,
  onChange,
  onSaved,
  onReload,
  onNew,
}: {
  tabs: OpenFile[];
  active: string | null;
  onActivate: (path: string) => void;
  onClose: (path: string) => void;
  onChange: (path: string, text: string) => void;
  onSaved: (path: string, file: FileContent) => void;
  onReload: (path: string) => void;
  onNew: () => void;
}) {
  const write = useWriteFile();
  const tab = tabs.find((t) => t.path === active) ?? null;
  const [langOverride, setLangOverride] = useState<Record<string, Lang>>({});
  const [fontSize, setFontSize] = useState(14);
  const [autoSave, setAutoSave] = useState(false);
  const [full, setFull] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [error, setError] = useState<string>();
  const panel = useRef<HTMLElement>(null);
  const dirty = (t: OpenFile) => t.text !== t.file.content;

  async function save(t: OpenFile) {
    setError(undefined);
    try {
      const saved = await write.mutateAsync({ path: t.path, content: t.text, expectedModifiedAt: t.file.modifiedAt });
      onSaved(t.path, saved);
    } catch (e) {
      if (!(e instanceof Error && e.message === 'Cancelled')) setError(e instanceof ApiError ? e.message : tr('Could not save'));
    }
  }

  // Auto save 1.5 s after typing stops.
  useEffect(() => {
    if (!autoSave || !tab || !dirty(tab) || tab.file.binary) return;
    const t = setTimeout(() => void save(tab), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSave, tab?.text]);

  // Ctrl/Cmd+S
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's' && tab) {
        e.preventDefault();
        void save(tab);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const lang = tab ? (langOverride[tab.path] ?? langOf(tab.path)) : 'plain';
  const ctl = 'h-[1.9rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.5rem] text-[0.74rem] text-ink outline-none';

  return (
    <section ref={panel} className={`flex min-h-0 flex-col rounded-card border border-line bg-panel ${full ? 'fixed inset-[1rem] z-50 shadow-2xl shadow-black/70' : ''}`}>
      <div className="flex h-[2.35rem] shrink-0 items-end gap-[0.2rem] border-b border-line px-[0.4rem]">
        {tabs.map((t) => (
          <div key={t.path} className={`flex h-[2rem] max-w-[11rem] items-center gap-[0.4rem] rounded-t-[0.35rem] px-[0.6rem] text-[0.74rem] ${t.path === active ? 'bg-brand/15 text-white shadow-[inset_0_-2px_0_#2f84fc]' : 'text-ink-2 hover:text-ink'}`}>
            <button type="button" onClick={() => onActivate(t.path)} className="truncate" title={t.path}>
              {nameOf(t.path)}
              {dirty(t) && <span className="ml-[0.25rem] text-amber">●</span>}
            </button>
            <button type="button" aria-label={tr('Close {v1}', { v1: nameOf(t.path) })} onClick={() => (!dirty(t) || confirm(tr('Discard unsaved changes to {v1}?', { v1: nameOf(t.path) }))) && onClose(t.path)} className="text-ink-2 hover:text-white">
              <X className="h-[0.8rem] w-[0.8rem]" />
            </button>
          </div>
        ))}
        <button type="button" aria-label={tr('New file')} onClick={onNew} className="mb-[0.35rem] ml-[0.2rem] text-ink-2 hover:text-white">
          <Plus className="h-[1rem] w-[1rem]" />
        </button>
        {full && (
          <button type="button" aria-label={tr('Exit fullscreen')} onClick={() => setFull(false)} className="mb-[0.35rem] ml-auto text-ink-2 hover:text-white">
            <X className="h-[1rem] w-[1rem]" />
          </button>
        )}
      </div>
      {tab ? (
        <>
          <div className="flex shrink-0 items-center gap-[0.4rem] px-[0.5rem] py-[0.45rem]">
            <List className="h-[1rem] w-[1rem] text-ink-2" />
            <span className="relative">
              <select aria-label={tr('Language')} value={lang} onChange={(e) => setLangOverride({ ...langOverride, [tab.path]: e.target.value as Lang })} className={`${ctl} appearance-none pr-[1.6rem]`}>
                {Object.entries(LANG_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-[0.4rem] h-[0.8rem] w-[0.8rem] -translate-y-1/2 text-ink-2" />
            </span>
            <select aria-label={tr('Font size')} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className={ctl}>
              {[12, 13, 14, 16, 18].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <span className="ml-[0.3rem] flex items-center gap-[0.4rem] text-[0.74rem] whitespace-nowrap text-ink">
              {tr('Auto Save')} <Toggle label={tr('Auto Save')} checked={autoSave} onChange={setAutoSave} />
            </span>
            <button type="button" aria-label={tr('Fullscreen')} onClick={() => setFull((f) => !f)} className={`${ctl} ml-auto flex items-center`}>
              <Expand className="h-[0.9rem] w-[0.9rem]" />
            </button>
            <button type="button" aria-label={tr('Reload from disk')} onClick={() => (!dirty(tab) || confirm(tr('Discard your changes and reload?'))) && onReload(tab.path)} className={`${ctl} flex items-center`}>
              <RefreshCw className="h-[0.9rem] w-[0.9rem]" />
            </button>
            <button type="button" disabled={write.isPending || !dirty(tab) || tab.file.binary} onClick={() => void save(tab)} className="flex h-[1.9rem] items-center gap-[0.35rem] rounded-[0.35rem] bg-brand-deep px-[0.8rem] text-[0.76rem] text-white hover:bg-brand disabled:opacity-50">
              <Save className="h-[0.9rem] w-[0.9rem]" /> {write.isPending ? tr('Saving…') : tr('Save')}
            </button>
          </div>
          {error && <p className="mx-[0.5rem] mb-[0.3rem] text-[0.72rem] text-red">{error}</p>}
          <div className="min-h-0 flex-1 border-t border-line">
            {tab.file.binary ? (
              <p className="p-[1rem] text-[0.8rem] text-ink-2">{tr('Binary file — use Download or the Image Preview.')}</p>
            ) : (
              <CodeEditor key={`${tab.path}@${tab.file.modifiedAt}`} initial={tab.text} lang={lang} fontSize={fontSize} readOnly={tab.file.truncated} onChange={(text) => onChange(tab.path, text)} onCursor={(line, col) => setCursor({ line, col })} />
            )}
          </div>
          <div className="flex h-[1.7rem] shrink-0 items-center gap-[1rem] border-t border-line px-[0.7rem] text-[0.66rem] text-ink-2">
            <span>{LANG_LABEL[lang]}</span>
            {tab.file.truncated && <span className="text-amber">{tr('Read-only: file larger than 2 MB')}</span>}
            <span className="ml-auto">
              {tr('Ln {line}, Col {col}', { line: cursor.line, col: cursor.col })}
            </span>
            <span>{bytes(new Blob([tab.text]).size)}</span>
          </div>
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center text-[0.8rem] text-ink-2">
          <span className="max-lg:hidden">{tr('Double-click a file to open it here.')}</span>
          <span className="lg:hidden">{tr('Tap a file twice to open it here.')}</span>
        </div>
      )}
    </section>
  );
}
