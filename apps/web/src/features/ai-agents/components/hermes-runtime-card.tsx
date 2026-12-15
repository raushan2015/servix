// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentTool, HermesConfigOverview } from '@servix/types';
import { ArrowUpCircle, Download, MessageSquare, RotateCcw, Settings2, ShieldCheck, SquareTerminal, Trash2 } from 'lucide-react';
import { t } from '@/lib/i18n';
import { agentTheme } from '../agent-themes';
import { AgentLogo } from './agent-logo';

const btn = 'flex h-[2rem] items-center justify-center gap-[0.38rem] rounded-[0.42rem] border px-[0.72rem] text-[0.76rem] font-medium transition disabled:opacity-50';

/**
 * Featured banner for the Servix-managed Hermes Agent runtime (`NousResearch/hermes-agent`, MIT):
 * runs under an isolated `servix-hermes` OS account, uses Servix's guarded `run_command` boundary,
 * and supports bring-your-own API keys or local Ollama/vLLM servers without opening a terminal.
 */
export function HermesRuntimeCard({
  tool,
  config,
  busy,
  resetting,
  onInstall,
  onUpdate,
  onConfigure,
  onMessaging,
  onResetSessions,
  onOpen,
  onRemove,
}: {
  tool: AiAgentTool;
  config?: HermesConfigOverview;
  busy: boolean;
  resetting: boolean;
  onInstall: () => void;
  onUpdate: () => void;
  onConfigure: () => void;
  onMessaging: () => void;
  onResetSessions: () => void;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const theme = agentTheme('hermes');
  const current = !tool.broken && !!tool.version && !!tool.latest && !tool.updateAvailable;
  const status = !tool.installed
    ? { label: t('Not installed'), cls: 'border-slate-500/40 bg-slate-500/15 text-slate-200', dot: 'bg-slate-400' }
    : tool.broken
      ? { label: t('Does not start'), cls: 'border-rose-400/50 bg-rose-500/15 text-rose-300', dot: 'bg-rose-400' }
      : tool.signedIn
        ? { label: t('Ready'), cls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300', dot: 'bg-emerald-400' }
        : { label: t('Provider needed'), cls: 'border-amber-400/50 bg-amber-500/15 text-amber-300', dot: 'bg-amber-400' };

  return (
    <section className={`mb-[0.85rem] overflow-hidden rounded-[0.7rem] border bg-panel ${theme.card}`}>
      <div aria-hidden="true" className={`h-[0.24rem] w-full bg-gradient-to-r ${theme.stripe}`} />
      <div className="flex flex-col gap-[0.8rem] p-[0.95rem] lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-[0.65rem]">
            <div className="shrink-0 rounded-[0.5rem] bg-white/5 p-[0.16rem] ring-1 ring-white/10">
              <AgentLogo tool="hermes" size="2rem" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-[0.45rem]">
                <h2 className="text-[0.98rem] font-semibold text-white">{t('Managed Open Runtime — Hermes Agent')}</h2>
                <span className={`inline-flex items-center gap-[0.3rem] rounded-full border px-[0.5rem] py-[0.1rem] text-[0.65rem] font-medium ${status.cls}`}>
                  <span aria-hidden="true" className={`h-[0.36rem] w-[0.36rem] rounded-full ${status.dot}`} />
                  {status.label}
                </span>
                <span className="inline-flex items-center gap-[0.25rem] rounded-full border border-emerald-400/30 bg-emerald-500/10 px-[0.48rem] py-[0.1rem] text-[0.64rem] text-emerald-200">
                  <ShieldCheck className="h-[0.72rem] w-[0.72rem]" />
                  {config?.runAsUser ? t('Isolated user: {user}', { user: config.runAsUser }) : t('Isolated runtime')}
                </span>
                {tool.installed && !tool.broken && (
                  <span
                    className={`inline-flex items-center gap-[0.28rem] rounded-full border px-[0.48rem] py-[0.1rem] text-[0.64rem] ${
                      config?.gatewayRunning
                        ? 'border-cyan-400/35 bg-cyan-500/12 text-cyan-200'
                        : 'border-white/15 bg-white/5 text-ink-2'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-[0.34rem] w-[0.34rem] rounded-full ${config?.gatewayRunning ? 'bg-cyan-400' : 'bg-slate-400'}`}
                    />
                    {config?.gatewayRunning
                      ? (config.connectedPlatformsCount ?? 0) > 0
                        ? t('Gateway running · {count} connected', { count: config.connectedPlatformsCount ?? 0 })
                        : t('Gateway running')
                      : t('Gateway stopped')}
                  </span>
                )}
              </div>
              <p className="mt-[0.18rem] text-[0.74rem] text-ink-2">
                {t('Open-source MIT agent from Nous Research for bring-your-own API keys and local Ollama / vLLM models, synced with stable GitHub releases.')}
              </p>
            </div>
          </div>

          <dl className="mt-[0.7rem] grid grid-cols-2 gap-x-[1rem] gap-y-[0.3rem] text-[0.73rem] sm:grid-cols-4">
            <div>
              <dt className="text-muted">{t('Installed')}</dt>
              <dd className="truncate font-medium text-sky-200">
                {tool.installed ? `${tool.version ?? t('yes')}${config?.commit ? ` · ${config.commit.slice(0, 7)}` : ''}` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('GitHub stable')}</dt>
              <dd className={`truncate ${tool.updateAvailable ? 'font-medium text-amber-300' : current ? 'text-emerald-300' : 'text-ink-2'}`}>
                {current ? t('{latest} — up to date', { latest: tool.latest ?? '' }) : (tool.latest ?? t('checking…'))}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('Active model')}</dt>
              <dd className="truncate font-medium text-white">
                {config?.activeProvider
                  ? `${config.activeProvider}${config.defaultModel ? ` · ${config.defaultModel}` : ''}`
                  : (tool.account ?? '—')}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t('Backups & sessions')}</dt>
              <dd className="truncate text-ink-2">
                {config ? t('{backups} backups · {sessions} sessions', { backups: config.backupsCount, sessions: config.activeSessionsCount }) : '—'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap items-center gap-[0.45rem] lg:shrink-0">
          {!tool.installed ? (
            <button type="button" disabled={busy} onClick={onInstall} className={`${btn} border-transparent ${theme.primaryBtn}`}>
              <Download className="h-[0.85rem] w-[0.85rem]" /> {t('Enable Hermes')}
            </button>
          ) : (
            <>
              {!tool.broken && (
                <>
                  <button type="button" onClick={onConfigure} className={`${btn} border-transparent ${theme.primaryBtn}`}>
                    <Settings2 className="h-[0.85rem] w-[0.85rem]" /> {t('Configure providers & model')}
                  </button>
                  <button
                    type="button"
                    onClick={onMessaging}
                    className={`${btn} border-cyan-400/40 bg-cyan-500/12 text-cyan-200 hover:border-cyan-300/60 hover:bg-cyan-500/20`}
                  >
                    <MessageSquare className="h-[0.85rem] w-[0.85rem]" /> {t('Messaging')}
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={onUpdate}
                className={`${btn} ${
                  tool.updateAvailable
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                    : 'border-white/15 bg-white/5 text-ink hover:border-cyan-400/50 hover:bg-cyan-500/10'
                }`}
              >
                {current ? <RotateCcw className="h-[0.85rem] w-[0.85rem]" /> : <ArrowUpCircle className="h-[0.85rem] w-[0.85rem]" />}
                {current ? t('Reinstall') : t('Update')}
              </button>
              {(config?.activeSessionsCount ?? 0) > 0 && (
                <button type="button" disabled={resetting} onClick={onResetSessions} className={`${btn} border-white/15 bg-white/5 text-ink-2 hover:border-amber-400/50 hover:text-amber-200`}>
                  {t('Reset my sessions')}
                </button>
              )}
              {!tool.broken && (
                <button type="button" onClick={onOpen} className={`${btn} border-white/15 bg-white/5 text-ink hover:border-cyan-400/50`}>
                  <SquareTerminal className="h-[0.85rem] w-[0.85rem]" /> {t('Terminal')}
                </button>
              )}
              <button type="button" disabled={busy} onClick={onRemove} aria-label={t('Remove {name}', { name: tool.name })} className={`${btn} border-white/15 bg-white/5 text-ink-2 hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-300`}>
                <Trash2 className="h-[0.85rem] w-[0.85rem]" />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
