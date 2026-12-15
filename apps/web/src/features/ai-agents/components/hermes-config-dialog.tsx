// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesConfigOverview, HermesProviderId } from '@servix/types';
import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import { useConfigureHermesProvider } from '../api/actions/use-configure-hermes-provider';
import { useRemoveHermesProvider } from '../api/actions/use-remove-hermes-provider';
import { useResetHermesSessions } from '../api/actions/use-reset-hermes-sessions';
import { useSetHermesModel } from '../api/actions/use-set-hermes-model';
import { HERMES_PROVIDER_OPTIONS } from '../hermes-providers';

/**
 * Native provider, API-key, local endpoint, and per-user session configuration dialog for Hermes Agent.
 * Secrets are submitted straight to the host agent via stdin and never displayed back.
 */
export function HermesConfigDialog({ config, onClose }: { config: HermesConfigOverview; onClose: () => void }) {
  const configure = useConfigureHermesProvider();
  const setModel = useSetHermesModel();
  const remove = useRemoveHermesProvider();
  const reset = useResetHermesSessions();

  const initialProvider = (config.activeProvider as HermesProviderId) || 'openrouter';
  const initialOpt = HERMES_PROVIDER_OPTIONS.find((o) => o.id === initialProvider) ?? HERMES_PROVIDER_OPTIONS[0]!;

  const [provider, setProvider] = useState<HermesProviderId>(initialOpt.id);
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState(config.baseUrl ?? initialOpt.defaultBaseUrl ?? '');
  const [defaultModel, setDefaultModel] = useState(config.defaultModel ?? initialOpt.defaultModel);
  const [label, setLabel] = useState('');

  const [modelProvider, setModelProvider] = useState<HermesProviderId>(initialOpt.id);
  const [modelName, setModelName] = useState(config.defaultModel ?? initialOpt.defaultModel);

  const selectedOpt = HERMES_PROVIDER_OPTIONS.find((o) => o.id === provider) ?? HERMES_PROVIDER_OPTIONS[0]!;
  const failure = configure.error ?? setModel.error ?? remove.error ?? reset.error;

  const pickProvider = (next: HermesProviderId) => {
    setProvider(next);
    const opt = HERMES_PROVIDER_OPTIONS.find((o) => o.id === next);
    if (opt) {
      setBaseUrl(opt.defaultBaseUrl ?? '');
      setDefaultModel(opt.defaultModel);
    }
  };

  const submitProvider = (e: FormEvent) => {
    e.preventDefault();
    configure.mutate(
      {
        provider,
        ...(apiKey.trim() && { apiKey: apiKey.trim() }),
        ...(baseUrl.trim() && { baseUrl: baseUrl.trim() }),
        ...(defaultModel.trim() && { defaultModel: defaultModel.trim() }),
        ...(label.trim() && { label: label.trim() }),
        makeDefault: true,
      },
      {
        onSuccess: (next) => {
          setApiKey('');
          setLabel('');
          if (next.activeProvider) setModelProvider(next.activeProvider as HermesProviderId);
          if (next.defaultModel) setModelName(next.defaultModel);
        },
      },
    );
  };

  const submitModel = (e: FormEvent) => {
    e.preventDefault();
    if (!modelName.trim()) return;
    setModel.mutate({ provider: modelProvider, defaultModel: modelName.trim() });
  };

  return (
    <Dialog
      title={t('Configure Hermes Agent')}
      subtitle={t('Add an API key or local LLM endpoint (Ollama, vLLM, LM Studio) and choose the default model for AI Chat.')}
      width="40rem"
      onClose={onClose}
    >
      <div className="space-y-[1.1rem]">
        {failure && (
          <p className="rounded-[0.4rem] border border-red/40 bg-red/10 px-[0.75rem] py-[0.5rem] text-[0.78rem] text-red">
            {failure.message}
          </p>
        )}

        {config.configuredProviders.length > 0 && (
          <div className="space-y-[0.5rem]">
            <h3 className="text-[0.8rem] font-semibold text-white">{t('Configured providers')}</h3>
            <ul className="divide-y divide-line rounded-[0.45rem] border border-line bg-surface">
              {config.configuredProviders.map((p) => (
                <li key={p.provider} className="flex items-center justify-between gap-[0.6rem] px-[0.75rem] py-[0.55rem]">
                  <div className="min-w-0">
                    <p className="flex items-center gap-[0.4rem] text-[0.8rem] font-medium text-white">
                      {p.name}
                      {p.active && (
                        <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-[0.42rem] py-[0.04rem] text-[0.62rem] text-emerald-300">
                          {t('Active')}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[0.72rem] text-muted">
                      {p.labels.length ? p.labels.join(', ') : t('{count} credential', { count: p.credentialCount })}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(p.provider)}
                    aria-label={t('Remove {name}', { name: p.name })}
                    className="inline-flex h-[1.85rem] items-center gap-[0.3rem] rounded-[0.35rem] border border-white/15 bg-white/5 px-[0.55rem] text-[0.72rem] text-ink-2 hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-300 disabled:opacity-50"
                  >
                    <Trash2 className="h-[0.78rem] w-[0.78rem]" /> {t('Remove')}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={submitModel} className="space-y-[0.7rem] rounded-[0.5rem] border border-line bg-surface p-[0.85rem]">
          <h3 className="text-[0.8rem] font-semibold text-white">{t('Active provider & default model')}</h3>
          <div className="grid grid-cols-1 gap-[0.65rem] sm:grid-cols-2">
            <Field label={t('Provider')}>
              <SelectInput value={modelProvider} onChange={(e) => setModelProvider(e.target.value as HermesProviderId)}>
                {HERMES_PROVIDER_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </SelectInput>
            </Field>
            <Field label={t('Default model')}>
              <TextInput value={modelName} onChange={(e) => setModelName(e.target.value)} placeholder="anthropic/claude-sonnet-4.6" />
            </Field>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={setModel.isPending || !modelName.trim()}
              className="rounded-[0.4rem] border border-cyan-400/40 bg-cyan-500/15 px-[0.85rem] py-[0.42rem] text-[0.78rem] font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
            >
              {setModel.isPending ? t('Saving…') : t('Apply default model')}
            </button>
          </div>
        </form>

        <form onSubmit={submitProvider} className="space-y-[0.7rem] rounded-[0.5rem] border border-line bg-surface p-[0.85rem]">
          <h3 className="text-[0.8rem] font-semibold text-white">{t('Add or update provider credential')}</h3>
          <Field label={t('Provider')}>
            <SelectInput value={provider} onChange={(e) => pickProvider(e.target.value as HermesProviderId)}>
              {HERMES_PROVIDER_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </SelectInput>
          </Field>

          {(selectedOpt.needsBaseUrl || provider === 'lmstudio') && (
            <Field
              label={t('Endpoint Base URL')}
              required={selectedOpt.needsBaseUrl}
              hint={t('OpenAI-compatible /v1 endpoint reachable from this server.')}
            >
              <div className="space-y-[0.4rem]">
                {provider === 'custom' && (
                  <div className="flex flex-wrap gap-[0.35rem]">
                    <button
                      type="button"
                      onClick={() => setBaseUrl('http://127.0.0.1:11434/v1')}
                      className="rounded-[0.35rem] border border-line-strong bg-field px-[0.5rem] py-[0.18rem] text-[0.7rem] text-ink-2 hover:text-white"
                    >
                      {t('Ollama preset (:11434)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBaseUrl('http://127.0.0.1:8000/v1')}
                      className="rounded-[0.35rem] border border-line-strong bg-field px-[0.5rem] py-[0.18rem] text-[0.7rem] text-ink-2 hover:text-white"
                    >
                      {t('vLLM preset (:8000)')}
                    </button>
                  </div>
                )}
                <TextInput
                  type="url"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="http://127.0.0.1:11434/v1"
                />
              </div>
            </Field>
          )}

          <Field
            label={selectedOpt.needsKey ? t('API key') : t('API key (optional for local servers)')}
            required={selectedOpt.needsKey}
            hint={t('Stored only on this server inside Hermes (0600); never returned in responses.')}
          >
            <TextInput
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={selectedOpt.needsKey ? 'sk-...' : t('Optional')}
            />
          </Field>

          <div className="grid grid-cols-1 gap-[0.65rem] sm:grid-cols-2">
            <Field label={t('Default model')}>
              <TextInput value={defaultModel} onChange={(e) => setDefaultModel(e.target.value)} placeholder={selectedOpt.defaultModel} />
            </Field>
            <Field label={t('Label (optional)')}>
              <TextInput value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('Primary key')} />
            </Field>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={configure.isPending || (selectedOpt.needsKey && !apiKey.trim()) || (selectedOpt.needsBaseUrl && !baseUrl.trim())}
              className="rounded-[0.4rem] bg-gradient-to-r from-amber-500 to-orange-500 px-[0.95rem] py-[0.45rem] text-[0.78rem] font-semibold text-white hover:from-amber-400 hover:to-orange-400 disabled:opacity-50"
            >
              {configure.isPending ? t('Saving…') : t('Save provider & activate')}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-[0.6rem] rounded-[0.5rem] border border-line bg-surface px-[0.85rem] py-[0.65rem]">
          <div>
            <p className="text-[0.78rem] font-medium text-white">{t('Per-user AI Chat sessions ({count} active)', { count: config.activeSessionsCount })}</p>
            <p className="text-[0.7rem] text-muted">{t('Each administrator has an isolated Hermes profile with shared memory disabled.')}</p>
          </div>
          <div className="flex gap-[0.4rem]">
            <button
              type="button"
              disabled={reset.isPending}
              onClick={() => reset.mutate({ scope: 'mine' })}
              className="rounded-[0.38rem] border border-white/15 bg-white/5 px-[0.65rem] py-[0.35rem] text-[0.72rem] text-ink hover:border-amber-400/50 disabled:opacity-50"
            >
              {t('Reset mine')}
            </button>
            <button
              type="button"
              disabled={reset.isPending}
              onClick={() => reset.mutate({ scope: 'all' })}
              className="rounded-[0.38rem] border border-white/15 bg-white/5 px-[0.65rem] py-[0.35rem] text-[0.72rem] text-ink-2 hover:border-rose-400/50 hover:text-rose-200 disabled:opacity-50"
            >
              {t('Reset all')}
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
