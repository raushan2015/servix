// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentTool } from '@servix/types';
import { ArrowUpCircle, Download, ExternalLink, KeyRound, LogOut, RotateCcw, SquareTerminal, Trash2 } from 'lucide-react';
import { t } from '@/lib/i18n';
import { agentTheme } from '../agent-themes';
import { AgentLimits } from './agent-limits';
import { AgentLogo } from './agent-logo';

const BADGE = {
  none: { wrap: 'border-slate-500/40 bg-slate-500/15 text-slate-200', dot: 'bg-slate-400' },
  warn: { wrap: 'border-amber-400/50 bg-amber-500/15 text-amber-300', dot: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]' },
  danger: { wrap: 'border-rose-400/50 bg-rose-500/15 text-rose-300', dot: 'bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.8)]' },
  good: { wrap: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300', dot: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]' },
} as const;

const btn = 'flex h-[1.95rem] items-center justify-center gap-[0.35rem] rounded-[0.4rem] border px-[0.62rem] text-[0.74rem] transition disabled:opacity-50';

/** One AI agent: what it is, how it stands on this server, its live usage limits, and what can be done with it. */
export function AgentCard({
  tool,
  busy,
  now,
  onInstall,
  onUpdate,
  onSignIn,
  onOpen,
  onSignOut,
  onRemove,
}: {
  tool: AiAgentTool;
  /** An install or update is under way: nothing else is started meanwhile. */
  busy: boolean;
  /** Current timestamp in ms for live limit reset countdowns. */
  now: number;
  onInstall: () => void;
  onUpdate: () => void;
  onSignIn: () => void;
  onOpen: () => void;
  onSignOut: () => void;
  onRemove: () => void;
}) {
  const theme = agentTheme(tool.key);
  // A server of its own (Orca) is running or not; an agent is signed in or not.
  const state = !tool.installed
    ? { label: t('Not installed'), badge: BADGE.none }
    : tool.broken
      ? { label: t('Does not start'), badge: BADGE.danger }
      : tool.signedIn
        ? { label: tool.server ? t('Running') : t('Signed in'), badge: BADGE.good }
        : { label: tool.server ? t('Not running') : t('Sign-in needed'), badge: BADGE.warn };
  // The newest release is the one installed: there is nothing to update to, only the same release to install again.
  const current = !tool.broken && !!tool.version && !!tool.latest && !tool.updateAvailable;
  const limits = tool.limits ?? [];

  return (
    <article className={`relative flex min-w-0 flex-col overflow-hidden rounded-[0.65rem] border bg-panel transition-all duration-200 ${theme.card}`}>
      <div aria-hidden="true" className={`h-[0.22rem] w-full bg-gradient-to-r ${theme.stripe}`} />
      <div className="flex min-w-0 flex-1 flex-col p-[0.85rem]">
        <div className="flex items-start gap-[0.7rem]">
          <div className="shrink-0 rounded-[0.5rem] bg-white/5 p-[0.12rem] ring-1 ring-white/10">
            <AgentLogo tool={tool.key} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-[0.4rem] truncate text-[0.94rem] font-semibold text-white">
              {tool.name}
              <a href={tool.homepage} target="_blank" rel="noreferrer" aria-label={t('{name} website', { name: tool.name })} className="inline-flex items-center justify-center text-ink-2 transition-colors hover:text-cyan-300">
                <ExternalLink className="h-[0.78rem] w-[0.78rem]" />
              </a>
            </p>
            <p className={`truncate text-[0.7rem] font-medium ${theme.vendorText}`}>{tool.vendor}</p>
          </div>
          <span className={`inline-flex shrink-0 items-center gap-[0.3rem] rounded-full border px-[0.48rem] py-[0.12rem] text-[0.62rem] font-medium whitespace-nowrap ${state.badge.wrap}`}>
            <span aria-hidden="true" className={`h-[0.36rem] w-[0.36rem] rounded-full ${state.badge.dot}`} />
            {state.label}
          </span>
        </div>

        <dl className="mt-[0.7rem] space-y-[0.26rem] text-[0.74rem]">
          <div className="flex justify-between gap-[0.6rem]">
            <dt className="text-muted">{t('Installed')}</dt>
            <dd className={`truncate ${tool.broken ? 'text-rose-300' : tool.installed ? 'font-medium text-sky-200' : 'text-muted'}`}>
              {tool.installed ? (tool.broken ? t('damaged — Update installs it again') : (tool.version ?? t('yes'))) : '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-[0.6rem]">
            <dt className="text-muted">{t('Newest release')}</dt>
            <dd className={`truncate ${tool.updateAvailable ? 'font-medium text-amber-300' : current ? 'text-emerald-300' : 'text-ink-2'}`}>
              {current ? t('{latest} — up to date', { latest: tool.latest ?? '' }) : (tool.latest ?? t('not announced'))}
            </dd>
          </div>
          <div className="flex justify-between gap-[0.6rem]">
            <dt className="text-muted">{tool.server ? t('Service') : t('Account')}</dt>
            <dd className={`truncate ${tool.signedIn ? 'font-medium text-white' : 'text-muted'}`}>
              {tool.signedIn ? (tool.server ? t('running') : (tool.account ?? t('signed in'))) : '—'}
            </dd>
          </div>
        </dl>

        <AgentLimits limits={limits} now={now} theme={theme} />

        {tool.plans.length > 0 && (
          <div className="mt-[0.6rem] flex flex-wrap gap-[0.28rem]">
            {tool.plans.slice(0, 4).map((p) => (
              <span key={p} className={`rounded-full border px-[0.42rem] py-[0.06rem] text-[0.6rem] font-medium whitespace-nowrap ${theme.planPill}`}>
                {p}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto flex flex-wrap gap-[0.4rem] pt-[0.8rem]">
          {!tool.installed ? (
            <button type="button" disabled={busy} onClick={onInstall} className={`${btn} flex-1 border-transparent font-medium ${theme.primaryBtn}`}>
              <Download className="h-[0.85rem] w-[0.85rem]" /> {t('Install')}
            </button>
          ) : (
            <>
              {tool.broken ? null : tool.signedIn || tool.server ? (
                <button type="button" onClick={onOpen} className={`${btn} flex-1 border-transparent font-medium ${theme.primaryBtn}`}>
                  <SquareTerminal className="h-[0.85rem] w-[0.85rem]" /> {t('Open')}
                </button>
              ) : (
                <button type="button" onClick={onSignIn} className={`${btn} flex-1 border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-orange-500/20 font-medium text-amber-200 hover:border-amber-300/70 hover:from-amber-500/30 hover:to-orange-500/30`}>
                  <KeyRound className="h-[0.85rem] w-[0.85rem] text-amber-300" /> {t('Sign in')}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={onUpdate}
                title={tool.updateAvailable ? t('Update to {latest}', { latest: tool.latest ?? '' }) : t('Install the newest release again')}
                className={`${btn} ${
                  tool.updateAvailable
                    ? 'border-amber-400/50 bg-amber-500/15 font-medium text-amber-300 hover:bg-amber-500/25'
                    : 'border-white/15 bg-white/5 text-ink hover:border-cyan-400/50 hover:bg-cyan-500/10'
                }`}
              >
                {current ? <RotateCcw className="h-[0.85rem] w-[0.85rem]" /> : <ArrowUpCircle className="h-[0.85rem] w-[0.85rem]" />} {current ? t('Reinstall') : t('Update')}
              </button>
              {tool.signedIn && !tool.server && (
                <button type="button" onClick={onSignOut} aria-label={t('Sign {name} out', { name: tool.name })} title={t('Sign out')} className={`${btn} border-white/15 bg-white/5 text-ink-2 hover:border-violet-400/50 hover:bg-violet-500/12 hover:text-violet-200`}>
                  <LogOut className="h-[0.85rem] w-[0.85rem]" />
                </button>
              )}
              <button type="button" disabled={busy} onClick={onRemove} aria-label={t('Remove {name}', { name: tool.name })} title={t('Remove')} className={`${btn} border-white/15 bg-white/5 text-ink-2 hover:border-rose-400/60 hover:bg-rose-500/15 hover:text-rose-300`}>
                <Trash2 className="h-[0.85rem] w-[0.85rem]" />
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
