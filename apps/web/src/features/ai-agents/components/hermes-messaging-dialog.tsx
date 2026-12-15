// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesPlatformInfo } from '@servix/types';
import { ChevronDown, ChevronRight, Download, Play, RefreshCw, ScrollText, Settings2, Square } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { TextInput } from '@/components/form/fields';
import { t } from '@/lib/i18n';
import { useControlHermesGateway } from '../api/actions/use-control-hermes-gateway';
import { useInstallHermesCatalogPlatform } from '../api/actions/use-install-hermes-catalog-platform';
import { useHermesMessaging } from '../api/queries';
import { HermesPairingPanel } from './hermes-pairing-panel';
import { HermesPlatformEditor } from './hermes-platform-editor';

const badgeForState = (p: HermesPlatformInfo): { label: string; cls: string } => {
  switch (p.state) {
    case 'connected':
      return { label: t('Connected'), cls: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300' };
    case 'pending_restart':
      return { label: t('Restart needed'), cls: 'border-amber-400/45 bg-amber-500/15 text-amber-300' };
    case 'gateway_stopped':
      return { label: t('Ready (gateway off)'), cls: 'border-sky-400/45 bg-sky-500/15 text-sky-200' };
    case 'startup_failed':
    case 'fatal':
    case 'error':
      return { label: t('Error'), cls: 'border-rose-400/45 bg-rose-500/15 text-rose-300' };
    case 'disabled':
      return { label: t('Disabled'), cls: 'border-slate-500/40 bg-slate-500/15 text-slate-300' };
    default:
      return { label: t('Not set up'), cls: 'border-white/15 bg-white/5 text-ink-2' };
  }
};

/**
 * Unified UI for configuring Hermes Agent's isolated Messaging Gateway: start/stop/restart the gateway
 * daemon, configure messaging platforms (Telegram, Discord, Slack, WhatsApp QR, Signal, Matrix, Email, etc.),
 * inspect logs, and approve DM pairing codes.
 */
export function HermesMessagingDialog({ onClose }: { onClose: () => void }) {
  const messaging = useHermesMessaging(true);
  const gatewayCtrl = useControlHermesGateway();
  const installCatalog = useInstallHermesCatalogPlatform();

  const [tab, setTab] = useState<'platforms' | 'pairing'>('platforms');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>('telegram');
  const [showLogs, setShowLogs] = useState(false);

  const data = messaging.data;
  const platforms = data?.platforms ?? [];
  const gw = data?.gateway;

  const q = search.trim().toLowerCase();
  const filtered = platforms.filter((p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
  const sorted = [...filtered].sort((a, b) => Number(b.enabled || b.configured) - Number(a.enabled || a.configured));
  const selected = platforms.find((p) => p.id === selectedId) ?? sorted[0] ?? null;

  const failure = messaging.error ?? gatewayCtrl.error ?? installCatalog.error;

  return (
    <Dialog
      title={t('Hermes Messaging Gateway')}
      subtitle={t('Connect Telegram, Discord, Slack, WhatsApp, Signal, Matrix, or Email directly to the isolated Hermes runtime.')}
      width="56rem"
      onClose={onClose}
    >
      <div className="space-y-[0.9rem]">
        {failure && (
          <p className="rounded-[0.4rem] border border-red/40 bg-red/10 px-[0.75rem] py-[0.45rem] text-[0.76rem] text-red">
            {failure.message}
          </p>
        )}

        {/* Gateway service header & controls */}
        <div className="rounded-[0.55rem] border border-line bg-surface p-[0.8rem]">
          <div className="flex flex-wrap items-center justify-between gap-[0.65rem]">
            <div>
              <div className="flex flex-wrap items-center gap-[0.45rem]">
                <span className="text-[0.86rem] font-semibold text-white">{t('Gateway daemon')}</span>
                <span
                  className={`inline-flex items-center gap-[0.3rem] rounded-full border px-[0.5rem] py-[0.08rem] text-[0.66rem] font-medium ${
                    gw?.running
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-500/40 bg-slate-500/15 text-slate-300'
                  }`}
                >
                  <span className={`h-[0.36rem] w-[0.36rem] rounded-full ${gw?.running ? 'bg-emerald-400' : 'bg-slate-400'}`} />
                  {gw?.running ? t('Running') : t('Stopped')}
                </span>
                {gw?.pid && <span className="font-mono text-[0.68rem] text-muted">PID {gw.pid}</span>}
                {gw?.serviceBackend && gw.serviceBackend !== 'none' && (
                  <span className="rounded-[0.3rem] border border-white/10 bg-white/5 px-[0.4rem] py-[0.05rem] text-[0.64rem] text-ink-2">
                    {gw.serviceBackend}
                  </span>
                )}
              </div>
              {gw?.exitReason && !gw.running && (
                <p className="mt-[0.2rem] text-[0.72rem] text-rose-300">{gw.exitReason}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-[0.4rem]">
              {gw?.running ? (
                <>
                  <button
                    type="button"
                    disabled={gatewayCtrl.isPending}
                    onClick={() => gatewayCtrl.mutate({ action: 'restart' })}
                    className="inline-flex h-[1.95rem] items-center gap-[0.32rem] rounded-[0.38rem] border border-cyan-400/40 bg-cyan-500/15 px-[0.7rem] text-[0.74rem] font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-[0.78rem] w-[0.78rem] ${gatewayCtrl.isPending ? 'animate-spin' : ''}`} /> {t('Restart')}
                  </button>
                  <button
                    type="button"
                    disabled={gatewayCtrl.isPending}
                    onClick={() => gatewayCtrl.mutate({ action: 'stop' })}
                    className="inline-flex h-[1.95rem] items-center gap-[0.32rem] rounded-[0.38rem] border border-rose-400/40 bg-rose-500/15 px-[0.7rem] text-[0.74rem] font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                  >
                    <Square className="h-[0.75rem] w-[0.75rem]" /> {t('Stop')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={gatewayCtrl.isPending || !data?.installed || data?.broken}
                  onClick={() => gatewayCtrl.mutate({ action: 'start' })}
                  className="inline-flex h-[1.95rem] items-center gap-[0.32rem] rounded-[0.38rem] bg-brand-deep px-[0.8rem] text-[0.74rem] font-medium text-white hover:bg-brand disabled:opacity-50"
                >
                  <Play className="h-[0.78rem] w-[0.78rem]" /> {gatewayCtrl.isPending ? t('Starting…') : t('Start gateway')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowLogs((v) => !v)}
                className="inline-flex h-[1.95rem] items-center gap-[0.3rem] rounded-[0.38rem] border border-white/15 bg-white/5 px-[0.65rem] text-[0.72rem] text-ink-2 hover:text-white"
              >
                <ScrollText className="h-[0.76rem] w-[0.76rem]" />
                {t('Logs')}
                {showLogs ? <ChevronDown className="h-[0.72rem] w-[0.72rem]" /> : <ChevronRight className="h-[0.72rem] w-[0.72rem]" />}
              </button>
            </div>
          </div>

          {showLogs && (
            <pre className="mt-[0.6rem] max-h-[11rem] overflow-auto rounded-[0.4rem] border border-white/10 bg-[#050d18] p-[0.6rem] font-mono text-[0.69rem] leading-[1rem] text-ink-2">
              {gw?.logTail.length ? gw.logTail.join('\n') : t('No gateway logs recorded yet.')}
            </pre>
          )}
        </div>

        {/* Navigation tabs */}
        <div className="flex items-center gap-[0.4rem] border-b border-line pb-[0.45rem]">
          <button
            type="button"
            onClick={() => setTab('platforms')}
            className={`rounded-[0.38rem] px-[0.75rem] py-[0.36rem] text-[0.76rem] font-medium transition ${
              tab === 'platforms' ? 'bg-brand-deep text-white' : 'text-ink-2 hover:bg-white/5 hover:text-white'
            }`}
          >
            {t('Platforms ({count})', { count: platforms.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab('pairing')}
            className={`rounded-[0.38rem] px-[0.75rem] py-[0.36rem] text-[0.76rem] font-medium transition ${
              tab === 'pairing' ? 'bg-brand-deep text-white' : 'text-ink-2 hover:bg-white/5 hover:text-white'
            }`}
          >
            {t('Pairing & access ({pending} pending)', { pending: data?.pendingPairings.length ?? 0 })}
          </button>
        </div>

        {messaging.isLoading ? (
          <p className="py-[1.5rem] text-center text-[0.8rem] text-ink-2">{t('Inspecting Hermes messaging gateway…')}</p>
        ) : tab === 'pairing' ? (
          <HermesPairingPanel
            platforms={platforms}
            pending={data?.pendingPairings ?? []}
            approved={data?.approvedPairings ?? []}
          />
        ) : (
          <div className="grid grid-cols-1 gap-[0.8rem] lg:grid-cols-[16.5rem_minmax(0,1fr)]">
            {/* Platform list column */}
            <div className="space-y-[0.55rem]">
              <TextInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('Filter platforms…')}
                className="h-[2rem] text-[0.76rem]"
              />
              <ul className="max-h-[25rem] space-y-[0.3rem] overflow-y-auto pr-[0.2rem]">
                {sorted.map((p) => {
                  const st = badgeForState(p);
                  const active = selected?.id === p.id;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(p.id)}
                        className={`flex w-full items-center justify-between gap-[0.45rem] rounded-[0.42rem] border px-[0.6rem] py-[0.46rem] text-left transition ${
                          active
                            ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                            : 'border-line bg-surface text-ink-2 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        <span className="min-w-0 flex-1 truncate text-[0.76rem] font-medium">{p.name}</span>
                        <span className={`shrink-0 rounded-full border px-[0.4rem] py-[0.02rem] text-[0.6rem] font-medium ${st.cls}`}>
                          {st.label}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {(data?.availableCatalog.length ?? 0) > 0 && (
                <div className="space-y-[0.35rem] border-t border-line pt-[0.55rem]">
                  <p className="text-[0.7rem] font-medium text-muted">{t('More catalog adapters')}</p>
                  <ul className="space-y-[0.28rem]">
                    {data!.availableCatalog.map((item) => (
                      <li key={item.name} className="flex items-center justify-between gap-[0.4rem] rounded-[0.38rem] border border-line bg-surface px-[0.55rem] py-[0.35rem]">
                        <span className="truncate text-[0.72rem] text-ink-2">{item.label || item.name}</span>
                        <button
                          type="button"
                          disabled={installCatalog.isPending}
                          onClick={() => installCatalog.mutate(item.name, { onSuccess: () => setSelectedId(item.name) })}
                          className="inline-flex h-[1.55rem] shrink-0 items-center gap-[0.25rem] rounded-[0.3rem] border border-white/15 bg-white/5 px-[0.45rem] text-[0.66rem] text-cyan-200 hover:border-cyan-400/50 disabled:opacity-50"
                        >
                          <Download className="h-[0.68rem] w-[0.68rem]" /> {t('Install')}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Selected platform editor column */}
            <div className="min-w-0">
              {selected ? (
                <HermesPlatformEditor key={selected.id} platform={selected} gatewayRunning={!!gw?.running} />
              ) : (
                <div className="flex h-[12rem] flex-col items-center justify-center rounded-[0.5rem] border border-line bg-surface p-[1rem] text-center text-[0.78rem] text-muted">
                  <Settings2 className="mb-[0.4rem] h-[1.2rem] w-[1.2rem]" />
                  {t('Select a messaging platform to configure it.')}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
