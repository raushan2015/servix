// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, ChevronDown, Compass, Plus, Server, Settings2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { ServerRoleBadge } from '@/features/connect/components/remote-banner';
import { t } from '@/lib/i18n';

/** Global server switcher placed in the top application bar across all Servix pages. */
export function GlobalServerSelector({ className }: { className?: string }) {
  const router = useRouter();
  const { activeId, activeServer, localServer, trustedPeers, canConnectRead, canConnectRequest, selectServer, openAddServer } =
    useActiveServer();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!canConnectRead && trustedPeers.length === 0 && activeId === 'local') return null;

  const isProd = activeServer.roleLabel === 'production';

  return (
    <div ref={box} className={`relative ${className ?? ''}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('Select active server')}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-[2.2rem] max-w-[17rem] items-center gap-[0.5rem] rounded-[0.45rem] border px-[0.65rem] text-left transition-colors ${
          isProd
            ? 'border-amber/45 bg-amber/10 hover:border-amber'
            : activeServer.isRemote
              ? 'border-brand/45 bg-brand/10 hover:border-brand'
              : 'border-line-strong bg-field hover:border-brand/60'
        }`}
      >
        <span
          className={`h-[0.5rem] w-[0.5rem] shrink-0 rounded-full ${
            activeServer.online ? 'bg-green shadow-[0_0_0.35rem_#17e67f]' : 'bg-red'
          }`}
        />
        <Server className="h-[0.85rem] w-[0.85rem] shrink-0 text-ink-2" />
        <span className="min-w-0 flex-1 truncate text-[0.8rem] font-medium text-white">{activeServer.name}</span>
        <ServerRoleBadge roleLabel={activeServer.roleLabel} customRoleLabel={activeServer.customRoleLabel} compact />
        <ChevronDown className="h-[0.9rem] w-[0.9rem] shrink-0 text-ink-2" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('Select Server')}
          className="absolute top-[2.6rem] left-0 z-50 w-[20.5rem] max-w-[calc(100vw-1.5rem)] rounded-[0.55rem] border border-line-strong bg-[#0a1a30] p-[0.35rem] shadow-2xl shadow-black/75"
        >
          <p className="px-[0.6rem] py-[0.35rem] text-[0.68rem] font-semibold tracking-[0.06em] text-muted uppercase">
            {t('Select Server')}
          </p>

          <button
            type="button"
            role="option"
            aria-selected={activeId === 'local'}
            onClick={() => {
              selectServer('local');
              setOpen(false);
            }}
            className={`flex w-full items-center gap-[0.6rem] rounded-[0.4rem] px-[0.6rem] py-[0.45rem] text-left transition-colors ${
              activeId === 'local' ? 'bg-brand/15 text-white' : 'text-ink hover:bg-white/5'
            }`}
          >
            <span className="h-[0.55rem] w-[0.55rem] shrink-0 rounded-full bg-green shadow-[0_0_0.35rem_#17e67f]" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-[0.4rem]">
                <span className="truncate text-[0.82rem] font-semibold text-white">{localServer.name}</span>
                <ServerRoleBadge roleLabel={localServer.roleLabel} customRoleLabel={localServer.customRoleLabel} compact />
              </span>
              <span className="block truncate text-[0.7rem] text-ink-2">
                {t('Local server')} · {localServer.address}
              </span>
            </span>
            {activeId === 'local' && <Check className="h-[0.95rem] w-[0.95rem] shrink-0 text-brand-2" />}
          </button>

          {trustedPeers.map((peer) => {
            const selected = activeId === peer.id;
            const online = peer.availabilityStatus === 'online';
            return (
              <button
                key={peer.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  selectServer(peer.id);
                  setOpen(false);
                }}
                className={`mt-[0.15rem] flex w-full items-center gap-[0.6rem] rounded-[0.4rem] px-[0.6rem] py-[0.45rem] text-left transition-colors ${
                  selected ? 'bg-brand/15 text-white' : 'text-ink hover:bg-white/5'
                }`}
              >
                <span
                  className={`h-[0.55rem] w-[0.55rem] shrink-0 rounded-full ${
                    online
                      ? 'bg-green shadow-[0_0_0.35rem_#17e67f]'
                      : peer.availabilityStatus === 'reconnecting'
                        ? 'bg-amber'
                        : 'bg-red'
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-[0.4rem]">
                    <span className="truncate text-[0.82rem] font-semibold text-white">{peer.displayName}</span>
                    <ServerRoleBadge roleLabel={peer.roleLabel} customRoleLabel={peer.customRoleLabel} compact />
                  </span>
                  <span className="block truncate text-[0.7rem] text-ink-2">
                    {online ? t('Connected server') : t('Offline')} · {peer.primaryAddress}
                    {online && peer.lastLatencyMs != null ? ` (${peer.lastLatencyMs} ms)` : ''}
                  </span>
                </span>
                {selected && <Check className="h-[0.95rem] w-[0.95rem] shrink-0 text-brand-2" />}
              </button>
            );
          })}

          {trustedPeers.length === 0 && (
            <p className="px-[0.6rem] py-[0.4rem] text-[0.73rem] text-muted">
              {t('No remote servers connected yet.')}
            </p>
          )}

          {canConnectRead && (
            <>
              <div className="my-[0.35rem] border-t border-line" />

              {canConnectRequest && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openAddServer();
                  }}
                  className="flex w-full items-center gap-[0.55rem] rounded-[0.38rem] px-[0.6rem] py-[0.42rem] text-left text-[0.8rem] text-ink hover:bg-white/5"
                >
                  <Plus className="h-[0.95rem] w-[0.95rem] text-brand-2" />
                  {t('Add Server')}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/settings/servix-connect?tab=discover');
                }}
                className="flex w-full items-center gap-[0.55rem] rounded-[0.38rem] px-[0.6rem] py-[0.42rem] text-left text-[0.8rem] text-ink hover:bg-white/5"
              >
                <Compass className="h-[0.95rem] w-[0.95rem] text-brand-2" />
                {t('Discover Servers')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/settings/servix-connect');
                }}
                className="flex w-full items-center gap-[0.55rem] rounded-[0.38rem] px-[0.6rem] py-[0.42rem] text-left text-[0.8rem] text-ink hover:bg-white/5"
              >
                <Settings2 className="h-[0.95rem] w-[0.95rem] text-ink-2" />
                {t('Manage Connections')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
