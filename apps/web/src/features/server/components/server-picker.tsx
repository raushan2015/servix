// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ServerSummary } from '@servix/types';
import { Check, ChevronDown, Compass, Plus, ServerCog, Settings2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { ServerRoleBadge } from '@/features/connect/components/remote-banner';
import { t } from '@/lib/i18n';

/** Unified server switcher in My Server headers, synchronized with the global active server context. */
export function ServerPicker({ servers, className }: { servers?: ServerSummary[]; className?: string }) {
  const router = useRouter();
  const { activeId, activeServer, localServer, trustedPeers, canConnectRead, canConnectRequest, selectServer, openAddServer } =
    useActiveServer();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const fallbackLocal = servers?.[0];
  const displayName = activeId === 'local' ? fallbackLocal?.name ?? localServer.name : activeServer.name;
  const displayAddr = activeId === 'local' ? fallbackLocal?.address ?? localServer.address : activeServer.address;

  return (
    <div ref={ref} className={`relative ${className ?? ''}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-[3.4rem] w-[18.6rem] max-lg:max-w-full items-center gap-[0.8rem] rounded-card border border-line-strong bg-panel px-[0.8rem] text-left hover:border-brand/60"
      >
        <span className="flex h-[2.1rem] w-[2.1rem] shrink-0 items-center justify-center rounded-[0.4rem] bg-brand/20 text-brand-2">
          <ServerCog className="h-[1.15rem] w-[1.15rem]" />
        </span>
        <span className="min-w-0 flex-1 leading-[1.1rem]">
          <span className="flex items-center gap-[0.35rem]">
            <span className="block truncate text-[0.84rem] font-semibold text-white uppercase">{displayName || '—'}</span>
            <ServerRoleBadge roleLabel={activeServer.roleLabel} customRoleLabel={activeServer.customRoleLabel} compact />
          </span>
          <span className="block truncate text-[0.7rem] text-ink-2">{displayAddr || t('No server connected')}</span>
        </span>
        <ChevronDown className="h-[1rem] w-[1rem] shrink-0 text-ink-2" />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute top-[3.7rem] right-0 z-40 w-full min-w-[18.6rem] rounded-[0.5rem] border border-line-strong bg-[#0a1a30] p-[0.3rem] shadow-2xl shadow-black/60"
        >
          <button
            type="button"
            role="option"
            aria-selected={activeId === 'local'}
            onClick={() => {
              selectServer('local');
              setOpen(false);
            }}
            className={`flex w-full items-center gap-[0.6rem] rounded-[0.35rem] px-[0.6rem] py-[0.45rem] text-left text-[0.8rem] ${
              activeId === 'local' ? 'bg-brand/15' : 'hover:bg-white/5'
            }`}
          >
            <span className={`h-[0.5rem] w-[0.5rem] shrink-0 rounded-full ${fallbackLocal?.online !== false ? 'bg-green' : 'bg-red'}`} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-white uppercase">{fallbackLocal?.name ?? localServer.name}</span>
              <span className="block truncate text-[0.7rem] text-ink-2">
                {t('Local server')} · {fallbackLocal?.address ?? localServer.address}
              </span>
            </span>
            {activeId === 'local' && <Check className="h-[0.85rem] w-[0.85rem] shrink-0 text-brand-2" />}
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
                className={`mt-[0.15rem] flex w-full items-center gap-[0.6rem] rounded-[0.35rem] px-[0.6rem] py-[0.45rem] text-left text-[0.8rem] ${
                  selected ? 'bg-brand/15' : 'hover:bg-white/5'
                }`}
              >
                <span className={`h-[0.5rem] w-[0.5rem] shrink-0 rounded-full ${online ? 'bg-green' : 'bg-red'}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-[0.35rem]">
                    <span className="truncate text-white uppercase">{peer.displayName}</span>
                    <ServerRoleBadge roleLabel={peer.roleLabel} customRoleLabel={peer.customRoleLabel} compact />
                  </span>
                  <span className="block truncate text-[0.7rem] text-ink-2">
                    {online ? t('Connected server') : t('Offline')} · {peer.primaryAddress}
                  </span>
                </span>
                {selected && <Check className="h-[0.85rem] w-[0.85rem] shrink-0 text-brand-2" />}
              </button>
            );
          })}

          {canConnectRead && (
            <>
              <div className="my-[0.3rem] border-t border-line" />
              {canConnectRequest && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openAddServer();
                  }}
                  className="flex w-full items-center gap-[0.5rem] rounded-[0.35rem] px-[0.6rem] py-[0.4rem] text-left text-[0.78rem] text-ink hover:bg-white/5"
                >
                  <Plus className="h-[0.85rem] w-[0.85rem] text-brand-2" />
                  {t('Add Server')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/settings/servix-connect?tab=discover');
                }}
                className="flex w-full items-center gap-[0.5rem] rounded-[0.35rem] px-[0.6rem] py-[0.4rem] text-left text-[0.78rem] text-ink hover:bg-white/5"
              >
                <Compass className="h-[0.85rem] w-[0.85rem] text-brand-2" />
                {t('Discover Servers')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  router.push('/settings/servix-connect');
                }}
                className="flex w-full items-center gap-[0.5rem] rounded-[0.35rem] px-[0.6rem] py-[0.4rem] text-left text-[0.78rem] text-ink hover:bg-white/5"
              >
                <Settings2 className="h-[0.85rem] w-[0.85rem] text-ink-2" />
                {t('Manage Connections')}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
