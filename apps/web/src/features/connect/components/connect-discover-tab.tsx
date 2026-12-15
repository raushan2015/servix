// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ConnectDiscoveredServer, ConnectDiscoveryResult } from '@servix/types';
import { Compass, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { useDiscoverServers } from '../api/actions/use-discover-servers';

export function ConnectDiscoverTab({
  discoveryEnabled,
  canRequest,
  onConnectDiscovered,
}: {
  discoveryEnabled: boolean;
  canRequest: boolean;
  onConnectDiscovered: (server: ConnectDiscoveredServer) => void;
}) {
  const discoverMut = useDiscoverServers();
  const [result, setResult] = useState<ConnectDiscoveryResult | null>(null);

  const runScan = async () => {
    const res = await discoverMut.mutateAsync();
    setResult(res);
  };

  return (
    <div className="space-y-[0.9rem]">
      <div className="flex flex-wrap items-center justify-between gap-[0.7rem] rounded-card border border-line bg-panel p-[1rem]">
        <div className="min-w-0">
          <h2 className="text-[0.95rem] font-semibold text-white">{t('Local Network Discovery (mDNS / DNS-SD)')}</h2>
          <p className="mt-[0.2rem] text-[0.78rem] text-ink-2">
            {t('Scans your local subnet for _servix._tcp.local. installations on demand. Discovery metadata is untrusted until verified.')}
          </p>
        </div>
        <button
          type="button"
          disabled={discoverMut.isPending || !discoveryEnabled}
          onClick={() => void runScan()}
          className="inline-flex h-[2.2rem] items-center gap-[0.45rem] rounded-[0.4rem] bg-brand px-[0.95rem] text-[0.8rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
        >
          <RefreshCw className={`h-[0.9rem] w-[0.9rem] ${discoverMut.isPending ? 'animate-spin' : ''}`} />
          {discoverMut.isPending ? t('Discovering…') : t('Discover Servers')}
        </button>
      </div>

      {!discoveryEnabled && (
        <div className="rounded-[0.45rem] border border-amber/35 bg-amber/10 px-[0.9rem] py-[0.65rem] text-[0.8rem] text-amber">
          {t('Local network discovery is currently disabled in Identity & Settings. You can still connect servers manually with Add Server.')}
        </div>
      )}

      {result?.warning && (
        <div className="flex items-start gap-[0.55rem] rounded-[0.45rem] border border-amber/35 bg-amber/10 px-[0.9rem] py-[0.65rem] text-[0.8rem] text-amber">
          <ShieldAlert className="mt-[0.1rem] h-[0.95rem] w-[0.95rem] shrink-0" />
          <span>{result.warning}</span>
        </div>
      )}

      {!result ? (
        <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-line-strong py-[3rem] text-center">
          <Compass className="h-[2rem] w-[2rem] text-muted" />
          <p className="mt-[0.7rem] text-[0.9rem] font-medium text-white">{t('Ready to discover nearby Servix servers')}</p>
          <p className="mt-[0.25rem] max-w-[30rem] text-[0.78rem] text-ink-2">
            {t('Click Discover Servers to search the local network. For routed networks, VLANs, or VPNs, use Add Server.')}
          </p>
        </div>
      ) : result.servers.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong py-[2.5rem] text-center">
          <p className="text-[0.88rem] font-medium text-white">{t('No other Servix installations found on the local network')}</p>
          <p className="mt-[0.25rem] text-[0.76rem] text-ink-2">
            {t('Last scanned at {time}. Multicast discovery does not cross VLANs or VPNs — use Add Server to enter an address manually.', {
              time: new Date(result.scannedAt).toLocaleTimeString(),
            })}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-[0.75rem] lg:grid-cols-2">
          {result.servers.map((srv) => (
            <div key={srv.installationId} className="flex flex-col justify-between gap-[0.7rem] rounded-card border border-line bg-panel p-[1rem]">
              <div>
                <div className="flex items-start justify-between gap-[0.5rem]">
                  <div>
                    <p className="text-[0.92rem] font-semibold text-white">{srv.displayName}</p>
                    <p className="text-[0.76rem] text-ink-2">
                      {srv.hostname} · {srv.primaryUrl}
                    </p>
                  </div>
                  <span
                    className={`rounded-[0.3rem] px-[0.45rem] py-[0.1rem] text-[0.68rem] font-medium ${
                      srv.relationshipStatus === 'connected'
                        ? 'bg-green/15 text-green'
                        : srv.relationshipStatus.startsWith('pending')
                          ? 'bg-amber/15 text-amber'
                          : srv.compatible
                            ? 'bg-brand/15 text-brand-2'
                            : 'bg-red/15 text-red'
                    }`}
                  >
                    {srv.relationshipStatus === 'connected'
                      ? t('Connected')
                      : srv.relationshipStatus === 'pending_outgoing'
                        ? t('Pending Approval')
                        : srv.relationshipStatus === 'pending_incoming'
                          ? t('Incoming Request')
                          : srv.compatible
                            ? t('Available')
                            : t('Incompatible')}
                  </span>
                </div>
                <p className="mt-[0.5rem] font-mono text-[0.72rem] text-muted">
                  Servix {srv.appVersion} · v{srv.protocolVersion}
                  {srv.shortFingerprint ? ` · ${srv.shortFingerprint}` : ''}
                </p>
              </div>
              <div className="flex items-center justify-between gap-[0.5rem] border-t border-line-soft pt-[0.65rem]">
                <span className="text-[0.72rem] text-muted">{t('Unverified until connected')}</span>
                {canRequest && srv.relationshipStatus !== 'connected' && (
                  <button
                    type="button"
                    disabled={!srv.compatible}
                    onClick={() => onConnectDiscovered(srv)}
                    className="inline-flex h-[2rem] items-center gap-[0.35rem] rounded-[0.38rem] bg-brand px-[0.8rem] text-[0.78rem] font-medium text-white hover:bg-brand/90 disabled:opacity-50"
                  >
                    <Plus className="h-[0.85rem] w-[0.85rem]" />
                    {t('Connect')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
