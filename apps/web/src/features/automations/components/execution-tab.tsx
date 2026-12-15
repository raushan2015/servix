// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type {
  AutomationCapabilities,
  AutomationCategory,
  AutomationDraftPayload,
  AutomationPolicy,
} from '@servix/types';
import { Folder, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FolderPickerDialog } from '@/components/pickers/folder-picker-dialog';
import { Btn } from '@/features/server/settings/components/btn';
import { t } from '@/lib/i18n';
import { AUTOMATION_CATEGORIES } from '../automations-format';

const INPUT = 'h-[2rem] rounded-[0.38rem] border border-line-strong bg-field px-[0.55rem] text-[0.76rem] text-white focus:border-brand focus:outline-none disabled:opacity-55';

export function ExecutionTab({
  draft,
  capabilities,
  disabled,
  canPrivileged,
  onChange,
}: {
  draft: AutomationDraftPayload;
  capabilities: AutomationCapabilities | undefined;
  disabled: boolean;
  canPrivileged: boolean;
  onChange: (patch: Partial<AutomationDraftPayload>) => void;
}) {
  const [newArg, setNewArg] = useState('');
  const [tagsInput, setTagsInput] = useState(draft.tags.join(', '));
  const [pickFolder, setPickFolder] = useState(false);
  const policy = draft.policy;

  const setPolicy = (patch: Partial<AutomationPolicy>) => onChange({ policy: { ...policy, ...patch } });
  const allowedUsers = capabilities?.allowedUsers ?? ['servix', 'nobody', 'root'];

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-[0.8rem] overflow-y-auto p-[0.85rem] lg:grid-cols-2">
      {/* General metadata */}
      <div className="space-y-[0.65rem] rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.8rem]">
        <h3 className="text-[0.8rem] font-semibold text-white">{t('General')}</h3>

        <label className="block space-y-[0.25rem]">
          <span className="text-[0.7rem] text-muted">{t('Description')}</span>
          <textarea
            rows={2}
            disabled={disabled}
            value={draft.description}
            onChange={(e) => onChange({ description: e.target.value })}
            placeholder={t('Explain what this automation does on the server...')}
            className="w-full rounded-[0.38rem] border border-line-strong bg-field p-[0.55rem] text-[0.76rem] text-white focus:border-brand focus:outline-none disabled:opacity-55"
          />
        </label>

        <div className="grid grid-cols-1 gap-[0.55rem] sm:grid-cols-2">
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Category')}</span>
            <select
              disabled={disabled}
              value={draft.category}
              onChange={(e) => onChange({ category: e.target.value as AutomationCategory })}
              className={`${INPUT} w-full`}
            >
              {AUTOMATION_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.label)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Tags (comma-separated)')}</span>
            <input
              type="text"
              disabled={disabled}
              value={tagsInput}
              onChange={(e) => {
                setTagsInput(e.target.value);
                const parsed = e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter((s) => /^[a-zA-Z0-9._-]+$/.test(s))
                  .slice(0, 12);
                onChange({ tags: parsed });
              }}
              placeholder="daily, maintenance"
              className={`${INPUT} w-full`}
            />
          </label>
        </div>

        {/* Structured arguments */}
        <div className="space-y-[0.4rem] border-t border-line-soft pt-[0.6rem]">
          <span className="block text-[0.72rem] font-medium text-ink">
            {t('Arguments (passed via argv without shell concatenation)')}
          </span>
          <div className="flex gap-[0.4rem]">
            <input
              type="text"
              disabled={disabled}
              value={newArg}
              onChange={(e) => setNewArg(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newArg.trim()) {
                  e.preventDefault();
                  setPolicy({ args: [...policy.args, newArg.trim()] });
                  setNewArg('');
                }
              }}
              placeholder="--verbose"
              className={`${INPUT} flex-1 font-mono`}
            />
            <Btn
              variant="outline"
              size="sm"
              disabled={disabled || !newArg.trim()}
              icon={<Plus className="h-[0.8rem] w-[0.8rem]" />}
              onClick={() => {
                if (!newArg.trim()) return;
                setPolicy({ args: [...policy.args, newArg.trim()] });
                setNewArg('');
              }}
            >
              {t('Add')}
            </Btn>
          </div>
          {policy.args.length > 0 && (
            <div className="flex flex-wrap gap-[0.35rem]">
              {policy.args.map((arg, idx) => (
                <span
                  key={`${arg}-${idx}`}
                  className="inline-flex items-center gap-[0.35rem] rounded-[0.32rem] border border-line-strong bg-panel px-[0.45rem] py-[0.18rem] font-mono text-[0.7rem] text-ink"
                >
                  {arg}
                  {!disabled && (
                    <button
                      type="button"
                      aria-label={t('Remove argument {arg}', { arg })}
                      onClick={() => setPolicy({ args: policy.args.filter((_, i) => i !== idx) })}
                      className="text-subtle hover:text-red"
                    >
                      <Trash2 className="h-[0.7rem] w-[0.7rem]" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Execution & privilege policy */}
      <div className="space-y-[0.65rem] rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.8rem]">
        <h3 className="text-[0.8rem] font-semibold text-white">{t('Execution & Resource Policy')}</h3>

        <div className="grid grid-cols-1 gap-[0.55rem] sm:grid-cols-2">
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Run as Linux user')}</span>
            <select
              disabled={disabled}
              value={policy.runAs}
              onChange={(e) => setPolicy({ runAs: e.target.value })}
              className={`${INPUT} w-full`}
            >
              {allowedUsers.map((u) => (
                <option key={u} value={u} disabled={u === 'root' && !canPrivileged}>
                  {u}
                  {u === 'root' ? ` (${t('privileged')})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Working directory')}</span>
            <div className="flex gap-[0.35rem]">
              <input
                type="text"
                disabled={disabled}
                value={policy.workingDirectory}
                onChange={(e) => setPolicy({ workingDirectory: e.target.value })}
                placeholder="/tmp"
                className={`${INPUT} min-w-0 flex-1 font-mono`}
              />
              {!disabled && (
                <Btn
                  variant="outline"
                  size="sm"
                  aria-label={t('Browse host folders')}
                  icon={<Folder className="h-[0.8rem] w-[0.8rem]" />}
                  onClick={() => setPickFolder(true)}
                />
              )}
            </div>
          </label>
        </div>

        {policy.runAs === 'root' && (
          <div className="flex items-start gap-[0.45rem] rounded-[0.42rem] border border-amber/40 bg-amber/10 p-[0.6rem] text-[0.72rem] text-amber">
            <ShieldAlert className="mt-[0.1rem] h-[0.95rem] w-[0.95rem] shrink-0" />
            <span>
              {t('Running as root grants full control of the Linux host. Publishing, enabling, or executing privileged scripts requires explicit authorization and password step-up confirmation.')}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-[0.55rem] sm:grid-cols-3">
          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Timeout (sec)')}</span>
            <input
              type="number"
              min={5}
              max={86400}
              disabled={disabled}
              value={policy.timeoutSec}
              onChange={(e) => setPolicy({ timeoutSec: Math.max(5, Number(e.target.value) || 600) })}
              className={`${INPUT} w-full`}
            />
          </label>

          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Retries')}</span>
            <input
              type="number"
              min={0}
              max={5}
              disabled={disabled}
              value={policy.retryCount}
              onChange={(e) => setPolicy({ retryCount: Math.min(5, Math.max(0, Number(e.target.value) || 0)) })}
              className={`${INPUT} w-full`}
            />
          </label>

          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Retry delay (sec)')}</span>
            <input
              type="number"
              min={5}
              max={3600}
              disabled={disabled}
              value={policy.retryDelaySec}
              onChange={(e) => setPolicy({ retryDelaySec: Math.max(5, Number(e.target.value) || 30) })}
              className={`${INPUT} w-full`}
            />
          </label>

          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Keep runs')}</span>
            <input
              type="number"
              min={5}
              max={500}
              disabled={disabled}
              value={policy.logRetentionCount}
              onChange={(e) => setPolicy({ logRetentionCount: Math.min(500, Math.max(5, Number(e.target.value) || 50)) })}
              className={`${INPUT} w-full`}
            />
          </label>

          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Keep days')}</span>
            <input
              type="number"
              min={1}
              max={365}
              disabled={disabled}
              value={policy.logRetentionDays}
              onChange={(e) => setPolicy({ logRetentionDays: Math.min(365, Math.max(1, Number(e.target.value) || 30)) })}
              className={`${INPUT} w-full`}
            />
          </label>

          <label className="space-y-[0.25rem]">
            <span className="text-[0.7rem] text-muted">{t('Max log (KB)')}</span>
            <input
              type="number"
              min={16}
              max={20480}
              disabled={disabled}
              value={Math.round(policy.maxLogBytes / 1024)}
              onChange={(e) => setPolicy({ maxLogBytes: Math.min(20480, Math.max(16, Number(e.target.value) || 1024)) * 1024 })}
              className={`${INPUT} w-full`}
            />
          </label>
        </div>
      </div>

      {pickFolder && (
        <FolderPickerDialog
          initial={policy.workingDirectory || '/'}
          subtitle={t('Choose the Linux directory where this automation starts.')}
          onClose={() => setPickFolder(false)}
          onPick={(p) => {
            setPolicy({ workingDirectory: p });
            setPickFolder(false);
          }}
        />
      )}
    </div>
  );
}
