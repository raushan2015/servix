// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSecretBinding, AutomationSecretMeta, AutomationVariable } from '@servix/types';
import { Braces, KeyRound, Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Btn } from '@/features/server/settings/components/btn';
import { Badge } from '@/features/server/settings/components/status-dot';
import { t } from '@/lib/i18n';

const INPUT = 'h-[2rem] rounded-[0.38rem] border border-line-strong bg-field px-[0.55rem] text-[0.76rem] text-white focus:border-brand focus:outline-none disabled:opacity-55';
const KEY_RE = /^[A-Z_][A-Z0-9_]{0,63}$/;

export function VariablesTab({
  variables,
  secretBindings,
  secrets,
  disabled,
  canManageSecrets,
  creatingSecret,
  onChangeVariables,
  onChangeSecretBindings,
  onCreateSecret,
  onDeleteSecret,
}: {
  variables: AutomationVariable[];
  secretBindings: AutomationSecretBinding[];
  secrets: AutomationSecretMeta[];
  disabled: boolean;
  canManageSecrets: boolean;
  creatingSecret: boolean;
  onChangeVariables: (next: AutomationVariable[]) => void;
  onChangeSecretBindings: (next: AutomationSecretBinding[]) => void;
  onCreateSecret: (payload: { name: string; description: string; value: string; scope: 'global' | 'automation' }) => Promise<void>;
  onDeleteSecret: (secretId: string) => Promise<void>;
}) {
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [bindEnv, setBindEnv] = useState('');
  const [bindSecretId, setBindSecretId] = useState('');
  const [secretName, setSecretName] = useState('');
  const [secretDesc, setSecretDesc] = useState('');
  const [secretVal, setSecretVal] = useState('');
  const [secretErr, setSecretErr] = useState<string | null>(null);

  const addVar = () => {
    const k = key.trim().toUpperCase();
    if (!KEY_RE.test(k)) {
      setError(t('Variable name must start with A-Z or _ and contain only A-Z, 0-9, and _.'));
      return;
    }
    if (variables.some((v) => v.key === k)) {
      setError(t('A variable named {key} already exists.', { key: k }));
      return;
    }
    setError(null);
    onChangeVariables([...variables, { key: k, value }]);
    setKey('');
    setValue('');
  };

  const addBinding = () => {
    const envName = bindEnv.trim().toUpperCase();
    if (!KEY_RE.test(envName)) {
      setSecretErr(t('Environment name must start with A-Z or _ and use uppercase letters, digits, or _.'));
      return;
    }
    const sec = secrets.find((s) => s.id === bindSecretId);
    if (!sec) {
      setSecretErr(t('Select a secret reference to bind.'));
      return;
    }
    if (secretBindings.some((b) => b.envName === envName)) {
      setSecretErr(t('Environment name {env} is already bound.', { env: envName }));
      return;
    }
    setSecretErr(null);
    onChangeSecretBindings([...secretBindings, { envName, secretId: sec.id, secretName: sec.name }]);
    setBindEnv('');
    setBindSecretId('');
  };

  const submitNewSecret = async () => {
    const n = secretName.trim();
    if (!/^[A-Za-z0-9._-]+$/.test(n) || !secretVal) {
      setSecretErr(t('Provide a valid secret name (letters, digits, . _ -) and non-empty value.'));
      return;
    }
    setSecretErr(null);
    await onCreateSecret({ name: n, description: secretDesc.trim(), value: secretVal, scope: 'global' });
    setSecretName('');
    setSecretDesc('');
    setSecretVal('');
  };

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-[0.75rem] overflow-y-auto p-[0.85rem] lg:grid-cols-2">
      {/* Non-secret environment variables */}
      <div className="space-y-[0.65rem] rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.8rem]">
        <div>
          <h3 className="flex items-center gap-[0.4rem] text-[0.8rem] font-semibold text-white">
            <Braces className="h-[0.95rem] w-[0.95rem] text-brand-2" /> {t('Environment Variables')}
          </h3>
          <p className="mt-[0.12rem] text-[0.7rem] text-muted">
            {t('Non-secret configuration passed directly into the script process environment.')}
          </p>
        </div>

        {!disabled && (
          <div className="flex flex-wrap gap-[0.4rem]">
            <input
              type="text"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="BACKUP_DIR"
              aria-label={t('Variable key')}
              className={`${INPUT} w-[10.5rem] font-mono uppercase`}
            />
            <input
              type="text"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addVar();
                }
              }}
              placeholder="/var/backups"
              aria-label={t('Variable value')}
              className={`${INPUT} min-w-[10rem] flex-1 font-mono`}
            />
            <Btn variant="outline" size="sm" icon={<Plus className="h-[0.8rem] w-[0.8rem]" />} onClick={addVar}>
              {t('Add')}
            </Btn>
          </div>
        )}

        {error && <p className="text-[0.72rem] text-red">{error}</p>}

        {variables.length === 0 ? (
          <p className="rounded-[0.4rem] border border-dashed border-line-strong px-[0.75rem] py-[1rem] text-center text-[0.72rem] text-muted">
            {t('No custom environment variables defined yet.')}
          </p>
        ) : (
          <div className="space-y-[0.35rem]">
            {variables.map((v, idx) => (
              <div key={v.key} className="flex items-center gap-[0.45rem] rounded-[0.38rem] border border-line-soft bg-panel p-[0.4rem]">
                <span className="w-[10rem] shrink-0 truncate font-mono text-[0.72rem] font-semibold text-brand-2">
                  {v.key}
                </span>
                <input
                  type="text"
                  disabled={disabled}
                  value={v.value}
                  aria-label={t('Value for {key}', { key: v.key })}
                  onChange={(e) => {
                    const next = [...variables];
                    next[idx] = { ...v, value: e.target.value };
                    onChangeVariables(next);
                  }}
                  className={`${INPUT} h-[1.75rem] flex-1 font-mono`}
                />
                {!disabled && (
                  <button
                    type="button"
                    aria-label={t('Remove {key}', { key: v.key })}
                    onClick={() => onChangeVariables(variables.filter((_, i) => i !== idx))}
                    className="flex h-[1.75rem] w-[1.75rem] items-center justify-center rounded-[0.35rem] text-subtle hover:bg-red/15 hover:text-red"
                  >
                    <Trash2 className="h-[0.8rem] w-[0.8rem]" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sealed secrets bindings & vault */}
      <div className="space-y-[0.65rem] rounded-[0.5rem] border border-line bg-panel-2/60 p-[0.8rem]">
        <div>
          <h3 className="flex items-center gap-[0.4rem] text-[0.8rem] font-semibold text-white">
            <KeyRound className="h-[0.95rem] w-[0.95rem] text-purple" /> {t('Secrets & Protected Bindings')}
          </h3>
          <p className="mt-[0.12rem] text-[0.7rem] text-muted">
            {t('Sealed on the host for offline cron execution, injected only into process env, redacted in logs, and never exported.')}
          </p>
        </div>

        {!disabled && (
          <div className="flex flex-wrap gap-[0.4rem]">
            <input
              type="text"
              value={bindEnv}
              onChange={(e) => setBindEnv(e.target.value)}
              placeholder="PGPASSWORD"
              aria-label={t('Secret env variable name')}
              className={`${INPUT} w-[10rem] font-mono uppercase`}
            />
            <select
              aria-label={t('Select secret reference')}
              value={bindSecretId}
              onChange={(e) => setBindSecretId(e.target.value)}
              className={`${INPUT} min-w-[10rem] flex-1`}
            >
              <option value="">{t('Choose a stored secret...')}</option>
              {secrets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <Btn variant="outline" size="sm" icon={<Lock className="h-[0.78rem] w-[0.78rem]" />} onClick={addBinding}>
              {t('Bind')}
            </Btn>
          </div>
        )}

        {secretBindings.length === 0 ? (
          <p className="rounded-[0.4rem] border border-dashed border-line-strong px-[0.75rem] py-[0.85rem] text-center text-[0.72rem] text-muted">
            {t('No secret references bound to this automation.')}
          </p>
        ) : (
          <div className="space-y-[0.32rem]">
            {secretBindings.map((b, idx) => (
              <div key={b.envName} className="flex items-center justify-between gap-[0.45rem] rounded-[0.38rem] border border-line-soft bg-panel px-[0.55rem] py-[0.4rem]">
                <div className="flex min-w-0 items-center gap-[0.45rem]">
                  <span className="font-mono text-[0.74rem] font-semibold text-purple">{b.envName}</span>
                  <span className="text-subtle">←</span>
                  <Badge tone="purple">{b.secretName || b.secretId}</Badge>
                </div>
                {!disabled && (
                  <button
                    type="button"
                    aria-label={t('Unbind {env}', { env: b.envName })}
                    onClick={() => onChangeSecretBindings(secretBindings.filter((_, i) => i !== idx))}
                    className="text-subtle hover:text-red"
                  >
                    <Trash2 className="h-[0.8rem] w-[0.8rem]" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Vault management for authorized owners/secret managers */}
        {canManageSecrets && (
          <div className="space-y-[0.5rem] border-t border-line-soft pt-[0.65rem]">
            <h4 className="flex items-center gap-[0.35rem] text-[0.74rem] font-semibold text-white">
              <ShieldCheck className="h-[0.85rem] w-[0.85rem] text-green" /> {t('Store New Secret (Step-Up Protected)')}
            </h4>
            <div className="grid grid-cols-1 gap-[0.4rem] sm:grid-cols-2">
              <input
                type="text"
                value={secretName}
                onChange={(e) => setSecretName(e.target.value)}
                placeholder="RESTIC_PASSWORD"
                aria-label={t('New secret name')}
                className={`${INPUT} font-mono`}
              />
              <input
                type="password"
                value={secretVal}
                onChange={(e) => setSecretVal(e.target.value)}
                placeholder={t('Secret value (write-only)')}
                aria-label={t('New secret value')}
                className={`${INPUT}`}
              />
            </div>
            <div className="flex gap-[0.4rem]">
              <input
                type="text"
                value={secretDesc}
                onChange={(e) => setSecretDesc(e.target.value)}
                placeholder={t('Optional description...')}
                aria-label={t('New secret description')}
                className={`${INPUT} flex-1`}
              />
              <Btn
                variant="primary"
                size="sm"
                disabled={creatingSecret || !secretName.trim() || !secretVal}
                onClick={() => void submitNewSecret()}
              >
                {creatingSecret ? t('Sealing...') : t('Create Secret')}
              </Btn>
            </div>
            {secretErr && <p className="text-[0.72rem] text-red">{secretErr}</p>}

            {secrets.length > 0 && (
              <div className="space-y-[0.25rem] pt-[0.25rem]">
                <span className="text-[0.68rem] text-subtle">{t('Stored secrets ({count})', { count: secrets.length })}</span>
                {secrets.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded-[0.32rem] bg-panel px-[0.55rem] py-[0.3rem] text-[0.72rem]">
                    <div className="min-w-0">
                      <span className="font-mono font-medium text-white">{s.name}</span>
                      {s.description && <span className="ml-[0.45rem] text-muted">{s.description}</span>}
                    </div>
                    <button
                      type="button"
                      aria-label={t('Delete secret {name}', { name: s.name })}
                      onClick={() => void onDeleteSecret(s.id)}
                      className="text-subtle hover:text-red"
                    >
                      <Trash2 className="h-[0.78rem] w-[0.78rem]" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
