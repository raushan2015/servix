// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentsOverview, ContainerItem, VmItem } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { Box, Bot, Monitor, Search, SquareTerminal, User, type LucideIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SETTINGS_NAV, settingsItemHref } from '@/features/server/settings/settings-nav-items';
import { t } from '@/lib/i18n';
import { qk } from '@/lib/query-keys';
import { AI_NAV, COMPUTE_NAV, SERVER_NAV } from './sidebar-nav-items';
import { NAV } from './top-bar';

interface SearchEntry {
  id: string;
  label: string;
  hint: string;
  href: string;
  keywords: string;
  icon: LucideIcon;
}

export function GlobalSearch({
  placeholder,
  serverAccess,
  serverManage,
  areas,
  settingsAccess,
  className,
  inputClassName,
}: {
  placeholder: string;
  serverAccess: boolean;
  serverManage: boolean;
  areas: readonly string[];
  settingsAccess: boolean;
  className: string;
  inputClassName: string;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const boxRef = useRef<HTMLLabelElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({ top: 48, left: 0, width: 270 });

  const entries = useMemo<SearchEntry[]>(() => {
    const out: SearchEntry[] = [];
    for (const n of NAV) {
      if (n.key === 'chat' && !serverManage) continue;
      if (n.key === 'settings' && !settingsAccess) continue;
      out.push({ id: `nav:${n.href}`, label: n.label, hint: n.href, href: n.href, keywords: `${n.label} ${n.key}`, icon: n.icon });
    }
    if (settingsAccess) {
      out.push({
        id: 'set:servix-connect',
        label: t('Servix Connect'),
        hint: t('Settings › Services'),
        href: '/settings/servix-connect',
        keywords: 'servix connect multi server discovery mdns peer remote',
        icon: Box,
      });
    }
    if (serverAccess) {
      for (const n of COMPUTE_NAV) {
        out.push({ id: `cmp:${n.href}`, label: `${t('Compute')} — ${n.label}`, hint: t('Servix Compute'), href: n.href, keywords: `compute ${n.label} ${n.href} pool policy protection reservation`, icon: n.icon });
      }
      for (const n of SERVER_NAV) {
        if (n.area && !areas.includes(n.area)) continue;
        out.push({ id: `srv:${n.href}`, label: n.label, hint: t('My Server'), href: n.href, keywords: `${n.label} ${n.area ?? 'overview'} ${n.href}`, icon: n.icon });
      }
      if (areas.includes('settings')) {
        out.push({
          id: 'set:automation',
          label: t('Automation'),
          hint: t('Settings › System & Maintenance'),
          href: '/settings/automation',
          keywords: 'automation scripts bash shell cron schedule jobs runner logs',
          icon: SquareTerminal,
        });
        for (const s of SETTINGS_NAV) {
          if (!s.slug) continue;
          const href = settingsItemHref(s);
          if (!href || out.some((x) => x.href === href)) continue;
          out.push({ id: `set:${s.slug}`, label: s.label, hint: s.hint, href, keywords: `${s.label} ${s.hint} ${s.slug}`, icon: s.icon });
        }
      }
    }
    if (serverManage) {
      for (const n of AI_NAV) {
        out.push({ id: `ai:${n.href}`, label: n.label, hint: t('AI'), href: n.href, keywords: `${n.label} ${n.href}`, icon: n.icon });
      }
    }
    out.push(
      { id: 'prof:main', label: t('User Profile'), hint: t('Manage your personal information, preferences, and security settings.'), href: '/profile', keywords: 'profile account user avatar', icon: User },
      { id: 'prof:api', label: t('API Keys'), hint: t('User Profile'), href: '/profile?tab=api', keywords: 'api keys token access secret', icon: User },
      { id: 'prof:sec', label: t('Security'), hint: t('User Profile'), href: '/profile?tab=security', keywords: 'password 2fa two-factor passkeys', icon: User },
    );

    if (serverAccess && areas.includes('docker')) {
      const containers = qc.getQueryData<ContainerItem[]>(qk.docker.containers) ?? [];
      for (const c of containers) {
        out.push({ id: `ctr:${c.id}`, label: c.name, hint: `Docker · ${c.image}`, href: '/server/docker', keywords: `docker container ${c.name} ${c.image}`, icon: Box });
      }
    }
    if (serverAccess && areas.includes('vms')) {
      const vms = qc.getQueryData<VmItem[]>(qk.vms.list) ?? [];
      for (const v of vms) {
        out.push({ id: `vm:${v.name}`, label: v.name, hint: `VM · ${v.os ?? v.osFamily}`, href: `/server/vms?vm=${encodeURIComponent(v.name)}`, keywords: `vm virtual machine ${v.name} ${v.os ?? ''}`, icon: Monitor });
      }
    }
    if (serverManage) {
      const agents = qc.getQueryData<AiAgentsOverview>(qk.aiAgents)?.tools ?? [];
      for (const a of agents) {
        out.push({ id: `agt:${a.key}`, label: a.name, hint: `${t('AI Agents')} · ${a.vendor}`, href: '/ai-agents', keywords: `agent ${a.name} ${a.key} ${a.vendor}`, icon: Bot });
      }
    }
    return out;
    // Re-evaluate when the user opens or types in search so newly cached queries are included.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, q, qc, serverAccess, serverManage, areas, settingsAccess]);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    const words = term.split(/\s+/);
    return entries
      .map((e) => {
        const hay = `${e.label} ${e.hint} ${e.keywords}`.toLowerCase();
        if (!words.every((w) => hay.includes(w))) return null;
        const exact = e.label.toLowerCase() === term ? 0 : e.label.toLowerCase().startsWith(term) ? 1 : 2;
        return { e, exact };
      })
      .filter((x): x is { e: SearchEntry; exact: number } => x !== null)
      .sort((a, b) => a.exact - b.exact || a.e.label.localeCompare(b.e.label))
      .slice(0, 8)
      .map((x) => x.e);
  }, [entries, q]);

  useEffect(() => {
    setActive(0);
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = boxRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 6, left: Math.max(8, r.left), width: Math.max(r.width, 260) });
    };
    place();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!boxRef.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    window.addEventListener('resize', place);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  const pick = (entry: SearchEntry) => {
    setOpen(false);
    setQ('');
    router.push(entry.href);
  };

  const showMenu = open && q.trim().length > 0 && typeof document !== 'undefined';

  return (
    <>
      <label ref={boxRef} className={className}>
        <Search className="h-[1rem] w-[1rem] shrink-0" strokeWidth={1.8} />
        <input
          type="search"
          value={q}
          placeholder={placeholder}
          aria-label={t('Search')}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              return;
            }
            if (!results.length) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((i) => (i + 1) % results.length);
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((i) => (i - 1 + results.length) % results.length);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const chosen = results[active] ?? results[0];
              if (chosen) pick(chosen);
            }
          }}
          className={inputClassName}
        />
      </label>
      {showMenu &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={t('Search')}
            style={{ top: pos.top, left: pos.left, width: pos.width }}
            className="fixed z-50 overflow-hidden rounded-[0.55rem] border border-line-strong bg-[#061529] shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
          >
            {results.length === 0 ? (
              <p className="px-[0.85rem] py-[0.7rem] text-[0.78rem] text-muted">{t('No results')}</p>
            ) : (
              <ul className="max-h-[20rem] overflow-y-auto py-[0.25rem]">
                {results.map((item, idx) => {
                  const Icon = item.icon;
                  const selected = idx === active;
                  return (
                    <li key={item.id} role="option" aria-selected={selected}>
                      <button
                        type="button"
                        onMouseEnter={() => setActive(idx)}
                        onClick={() => pick(item)}
                        className={`flex w-full items-center gap-[0.65rem] px-[0.8rem] py-[0.45rem] text-left text-[0.8rem] ${selected ? 'bg-brand-deep/70 text-white' : 'text-ink hover:bg-white/5'}`}
                      >
                        <Icon className="h-[0.95rem] w-[0.95rem] shrink-0 text-brand-2" strokeWidth={1.8} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-white">{item.label}</span>
                          <span className="block truncate text-[0.68rem] text-ink-2">{item.hint}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
