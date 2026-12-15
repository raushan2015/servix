// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type {
  AutomationCapabilities,
  AutomationLanguage,
  AutomationPreflightResult,
} from '@servix/types';
import {
  AlertTriangle,
  Braces,
  CheckCircle2,
  FileCode2,
  HelpCircle,
  Maximize2,
  Minimize2,
  Server,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { ScriptCodeEditor } from '@/components/editor/script-code-editor';
import { Btn } from '@/features/server/settings/components/btn';
import { t } from '@/lib/i18n';
import {
  LANGUAGE_LABELS,
  STARTER_TEMPLATES,
  categoryMeta,
  type QuickTemplateItem,
} from '../automations-format';

export function ScriptEditorTab({
  editorKey,
  language,
  source,
  variableCount,
  capabilities,
  preflight,
  preflighting,
  canEdit,
  canReadSource,
  dirty,
  onLanguageChange,
  onSourceChange,
  onPreflight,
  onSaveDraft,
  onApplyTemplate,
  onOpenVariables,
  onOpenHostPicker,
  onViewAllTemplates,
}: {
  editorKey: string;
  language: AutomationLanguage;
  source: string;
  variableCount: number;
  capabilities: AutomationCapabilities | undefined;
  preflight: AutomationPreflightResult | null;
  preflighting: boolean;
  canEdit: boolean;
  canReadSource: boolean;
  dirty: boolean;
  onLanguageChange: (language: AutomationLanguage) => void;
  onSourceChange: (source: string) => void;
  onPreflight: () => void;
  onSaveDraft: () => void;
  onApplyTemplate: (tpl: QuickTemplateItem) => void;
  onOpenVariables: () => void;
  onOpenHostPicker: () => void;
  onViewAllTemplates: () => void;
}) {
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [fullscreen, setFullscreen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const selectedInterp = capabilities?.interpreters.find((i) => i.language === language);

  if (!canReadSource) {
    return (
      <div className="flex flex-1 items-center justify-center p-[2rem] text-center text-[0.8rem] text-muted">
        {t('Your role can inspect automation summaries, but viewing or editing script source requires the automation:read_logs permission.')}
      </div>
    );
  }

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-app p-[1rem]'
          : 'grid min-h-0 flex-1 grid-cols-1 gap-[0.65rem] p-[0.75rem] xl:grid-cols-[minmax(0,1fr)_14.5rem]'
      }
    >
      <div className="flex min-h-0 flex-col overflow-hidden rounded-[0.5rem] border border-line bg-[#020b18]">
        {/* Editor toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-[0.5rem] border-b border-line bg-panel-2 px-[0.65rem] py-[0.45rem]">
          <div className="flex items-center gap-[0.5rem]">
            <label htmlFor="script-language-select" className="text-[0.72rem] text-muted">
              {t('Script Type')}
            </label>
            <select
              id="script-language-select"
              value={language}
              disabled={!canEdit}
              onChange={(e) => onLanguageChange(e.target.value as AutomationLanguage)}
              className="h-[1.8rem] rounded-[0.35rem] border border-line-strong bg-field px-[0.55rem] text-[0.74rem] text-white"
            >
              {(['bash', 'sh', 'python3', 'node'] as AutomationLanguage[]).map((lang) => {
                const info = capabilities?.interpreters.find((i) => i.language === lang);
                const missing = info && !info.available;
                return (
                  <option key={lang} value={lang}>
                    {LANGUAGE_LABELS[lang]}
                    {missing ? ` (${t('not installed')})` : ''}
                  </option>
                );
              })}
            </select>
            {selectedInterp && !selectedInterp.available && (
              <span className="inline-flex items-center gap-[0.25rem] text-[0.68rem] text-red">
                <AlertTriangle className="h-[0.75rem] w-[0.75rem]" />
                {t('Interpreter unavailable on host')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-[0.4rem]">
            {canEdit && (
              <Btn
                variant="outline"
                size="xs"
                disabled={preflighting}
                icon={<ShieldCheck className="h-[0.78rem] w-[0.78rem] text-brand-2" />}
                onClick={onPreflight}
              >
                {preflighting ? t('Checking...') : t('Preflight Check')}
              </Btn>
            )}
            <Btn
              variant="outline"
              size="xs"
              aria-label={fullscreen ? t('Exit fullscreen') : t('Fullscreen editor')}
              icon={fullscreen ? <Minimize2 className="h-[0.75rem] w-[0.75rem]" /> : <Maximize2 className="h-[0.75rem] w-[0.75rem]" />}
              onClick={() => setFullscreen((v) => !v)}
            >
              {fullscreen ? t('Exit') : t('Fullscreen')}
            </Btn>
          </div>
        </div>

        {/* CodeMirror 6 surface */}
        <div className="min-h-[15rem] flex-1 overflow-hidden">
          <ScriptCodeEditor
            key={editorKey}
            initial={source}
            language={language}
            readOnly={!canEdit}
            onChange={onSourceChange}
            onCursor={(line, col) => setCursor({ line, col })}
            onSaveShortcut={() => {
              if (canEdit) onSaveDraft();
            }}
          />
        </div>

        {/* Preflight diagnostics banner */}
        {preflight && (
          <div className="border-t border-line bg-panel-2/90 px-[0.7rem] py-[0.5rem]">
            <div className="mb-[0.3rem] flex items-center justify-between text-[0.72rem] font-medium">
              <span className={preflight.ok ? 'text-green' : 'text-red'}>
                {preflight.ok ? t('Preflight checks passed') : t('Preflight found blocking issues')}
              </span>
              <span className="text-[0.66rem] text-muted">{t('Non-executing syntax & host validation')}</span>
            </div>
            <div className="grid gap-[0.25rem] sm:grid-cols-2">
              {preflight.checks.map((chk) => (
                <div key={chk.id} className="flex items-start gap-[0.35rem] text-[0.68rem]">
                  {chk.status === 'pass' && <CheckCircle2 className="mt-[0.1rem] h-[0.78rem] w-[0.78rem] shrink-0 text-green" />}
                  {chk.status === 'warn' && <AlertTriangle className="mt-[0.1rem] h-[0.78rem] w-[0.78rem] shrink-0 text-amber" />}
                  {chk.status === 'fail' && <XCircle className="mt-[0.1rem] h-[0.78rem] w-[0.78rem] shrink-0 text-red" />}
                  <span className="text-ink-2">
                    <strong className="text-white">{chk.label}:</strong> {chk.detail}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Editor status bar */}
        <div className="flex flex-wrap items-center justify-between gap-[0.5rem] border-t border-line bg-panel-2 px-[0.7rem] py-[0.32rem] text-[0.68rem] text-muted">
          <div className="flex items-center gap-[0.8rem]">
            <span>{LANGUAGE_LABELS[language]}</span>
            <span className="tabular-nums">
              {t('Ln {line}, Col {col}', { line: cursor.line, col: cursor.col })}
            </span>
            {dirty && <span className="text-amber">{t('Unsaved draft (Ctrl+S to save)')}</span>}
          </div>
          <div className="flex items-center gap-[0.75rem]">
            <button type="button" onClick={onOpenVariables} className="inline-flex items-center gap-[0.25rem] hover:text-white">
              <Braces className="h-[0.75rem] w-[0.75rem]" />
              {t('Variables ({count})', { count: variableCount })}
            </button>
            <button type="button" onClick={() => setShowHelp((v) => !v)} className="inline-flex items-center gap-[0.25rem] hover:text-white">
              <HelpCircle className="h-[0.75rem] w-[0.75rem]" />
              {t('Script Help')}
            </button>
          </div>
        </div>

        {showHelp && (
          <div className="border-t border-line-soft bg-panel px-[0.75rem] py-[0.5rem] text-[0.7rem] text-ink-2">
            {t('Editing a draft never modifies the active scheduled version. Click Publish to stage an immutable revision and reconcile cron. Runtime env vars include SERVIX_AUTOMATION_ID, SERVIX_AUTOMATION_NAME, SERVIX_RUN_ID, and SERVIX_RUN_TRIGGER.')}
          </div>
        )}
      </div>

      {/* Collapsible Quick Actions & Common Templates right rail (matches mockup) */}
      {!fullscreen && (
        <aside className="flex flex-col gap-[0.65rem]">
          <div className="rounded-[0.5rem] border border-line bg-panel-2/70 p-[0.65rem]">
            <h3 className="mb-[0.45rem] text-[0.74rem] font-semibold text-white">{t('Quick Actions')}</h3>
            <div className="space-y-[0.3rem]">
              <button
                type="button"
                onClick={onOpenVariables}
                className="flex w-full items-center gap-[0.45rem] rounded-[0.35rem] px-[0.45rem] py-[0.36rem] text-left text-[0.72rem] text-ink-2 hover:bg-panel-3 hover:text-white"
              >
                <Braces className="h-[0.82rem] w-[0.82rem] text-brand-2" /> {t('Variables & Secrets')}
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={onOpenHostPicker}
                  className="flex w-full items-center gap-[0.45rem] rounded-[0.35rem] px-[0.45rem] py-[0.36rem] text-left text-[0.72rem] text-ink-2 hover:bg-panel-3 hover:text-white"
                >
                  <Server className="h-[0.82rem] w-[0.82rem] text-cyan" /> {t('Insert Host Resource')}
                </button>
              )}
              <button
                type="button"
                onClick={onViewAllTemplates}
                className="flex w-full items-center gap-[0.45rem] rounded-[0.35rem] px-[0.45rem] py-[0.36rem] text-left text-[0.72rem] text-ink-2 hover:bg-panel-3 hover:text-white"
              >
                <FileCode2 className="h-[0.82rem] w-[0.82rem] text-purple" /> {t('Browse Templates')}
              </button>
              {canEdit && (
                <button
                  type="button"
                  disabled={preflighting}
                  onClick={onPreflight}
                  className="flex w-full items-center gap-[0.45rem] rounded-[0.35rem] px-[0.45rem] py-[0.36rem] text-left text-[0.72rem] text-ink-2 hover:bg-panel-3 hover:text-white disabled:opacity-50"
                >
                  <ShieldCheck className="h-[0.82rem] w-[0.82rem] text-green" /> {t('Preflight Syntax Check')}
                </button>
              )}
            </div>
          </div>

          <div className="rounded-[0.5rem] border border-line bg-panel-2/70 p-[0.65rem]">
            <div className="mb-[0.45rem] flex items-center justify-between">
              <h3 className="text-[0.74rem] font-semibold text-white">{t('Common Templates')}</h3>
              <button type="button" onClick={onViewAllTemplates} className="text-[0.68rem] text-purple hover:underline">
                {t('View All')}
              </button>
            </div>
            <div className="space-y-[0.25rem]">
              {STARTER_TEMPLATES.map((tpl) => {
                const meta = categoryMeta(tpl.category);
                const Icon = meta.icon;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => onApplyTemplate(tpl)}
                    className="flex w-full items-center gap-[0.45rem] rounded-[0.35rem] px-[0.45rem] py-[0.36rem] text-left text-[0.72rem] text-ink-2 hover:bg-panel-3 hover:text-white disabled:opacity-45"
                  >
                    <Icon className="h-[0.82rem] w-[0.82rem] shrink-0 text-muted" />
                    <span className="truncate">{t(tpl.name)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
