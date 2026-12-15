// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbShare } from '@servix/types';
import { Ban, CirclePlay, ExternalLink, FolderOpen, Maximize2, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNow } from '@/lib/use-now';
import { folderColor, LEVEL_LABEL } from '../smb-format';
import { FolderIcon } from './folder-icon';
import type { ShareAction } from './shares-table';
import { t as tr } from '@/lib/i18n';

type Tab = 'overview' | 'permissions' | 'access' | 'advanced';

const when = (iso: string | null, now: Date | null) => (!iso || !now ? '—' : new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }));

/** The selected share: identity, facts per tab, and its main actions. */
export function ShareDetailCard({ share, onAction, onExpand }: { share: SmbShare | null; onAction: (s: SmbShare, a: ShareAction) => void; onExpand: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const now = useNow();
  if (!share) {
    return <section className="flex items-center justify-center rounded-card border border-line bg-panel p-[1rem] text-[0.84rem] text-ink-2">{tr('Select a share.')}</section>;
  }
  const rows: [string, React.ReactNode][] =
    tab === 'overview'
      ? [
          ['Share Name', share.name],
          ['Path', share.path],
          ['Description', share.comment || '—'],
          ['Status', <span key="s" className={`flex items-center gap-[0.4rem] ${share.enabled ? 'text-green' : 'text-red'}`}><span className={`h-[0.55rem] w-[0.55rem] rounded-full ${share.enabled ? 'bg-green' : 'bg-red'}`} />{share.enabled ? tr('Active') : tr('Disabled')}</span>],
          ['Created', share.managed ? when(share.createdAt, now) : 'Before Servix'],
          ['Last Modified', when(share.updatedAt, now)],
        ]
      : tab === 'permissions'
        ? share.grants.map((g) => [g.kind === 'everyone' ? 'Everyone (guests)' : g.kind === 'users' ? 'All Samba users' : `${g.kind === 'group' ? 'Group' : 'User'} ${g.name}`, <span key={g.kind + g.name} className={g.level === 'none' ? 'text-red' : g.level === 'read' ? 'text-amber' : 'text-green'}>{LEVEL_LABEL[g.level]}</span>])
        : tab === 'access'
          ? [
              ['Hosts Allow', share.hostsAllow || 'Any'],
              ['Hosts Deny', share.hostsDeny || 'None'],
              ['Guests', share.guestOk ? 'Allowed' : 'Not allowed'],
              ['Visible to', share.hideUnreadable ? 'Users with access' : 'Everyone browsing'],
            ]
          : [
              ['VFS Modules', [share.customVfs, share.recycleBin && 'recycle', share.audit && 'full_audit'].filter(Boolean).join(' ') || 'None'],
              ['Recycle Bin', share.recycleBin ? '.recycle/<user>' : 'Off'],
              ['Activity Log', share.audit ? 'On' : 'Off'],
              ['Folder', share.pathExists ? 'Exists' : 'Missing'],
              ['Managed by', share.managed ? 'Servix' : 'smb.conf'],
            ];
  const btn = 'flex h-[2rem] items-center justify-center gap-[0.45rem] rounded-[0.4rem] border border-line-strong text-[0.82rem] text-ink hover:border-brand/60';
  return (
    <section className="flex min-h-0 flex-col rounded-card border border-line bg-panel px-[0.8rem] pt-[0.75rem] pb-[0.7rem]">
      <header className="flex items-start gap-[0.8rem]">
        <FolderIcon color={folderColor(share.name)} size="2.6rem" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[1.1rem] font-semibold text-white">{share.name}</h2>
          <p className="truncate text-[0.8rem] text-ink">{share.path}</p>
        </div>
        <span className={`mt-[0.2rem] flex items-center gap-[0.35rem] rounded-full border px-[0.6rem] py-[0.1rem] text-[0.78rem] ${share.enabled ? 'border-green/30 bg-green/10 text-green' : 'border-red/30 bg-red/10 text-red'}`}>
          <span className={`h-[0.5rem] w-[0.5rem] rounded-full ${share.enabled ? 'bg-green' : 'bg-red'}`} /> {share.enabled ? tr('Active') : tr('Disabled')}
        </span>
        <button type="button" aria-label={tr('Open share settings')} onClick={onExpand} className="mt-[0.3rem] text-ink-2 hover:text-white">
          <Maximize2 className="h-[0.9rem] w-[0.9rem]" />
        </button>
      </header>
      <div role="tablist" className="mt-[0.5rem] grid grid-cols-4 border-b border-line">
        {(['overview', 'permissions', 'access', 'advanced'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`h-[1.95rem] text-[0.8rem] capitalize ${tab === t ? 'rounded-t-[0.35rem] bg-[#0d3a8a] text-white shadow-[inset_0_-2px_0_#4fbffd]' : 'text-ink hover:bg-white/5'}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="mt-[0.55rem] flex min-h-0 flex-1 gap-[0.8rem]">
        {tab === 'overview' && (
          <span className="flex h-[6.2rem] w-[6.2rem] shrink-0 items-center justify-center rounded-[0.5rem] bg-[#0b1d36]">
            <FolderIcon color={folderColor(share.name)} size="3.4rem" />
          </span>
        )}
        <dl className="scrollbar-thin grid min-w-0 flex-1 auto-rows-min grid-cols-[6rem_minmax(0,1fr)] gap-y-[0.12rem] overflow-y-auto text-[0.76rem] leading-[1.02rem]">
          {rows.map(([k, v], i) => (
            <div key={`${k}${i}`} className="contents">
              <dt className="truncate text-ink-2">{k}</dt>
              <dd className="truncate text-white">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mt-[0.5rem] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[0.4rem]">
        <button type="button" onClick={() => onAction(share, 'open')} className={btn}>
          <ExternalLink className="h-[0.9rem] w-[0.9rem]" /> {tr('Open')}
        </button>
        <button type="button" onClick={() => onAction(share, 'browse')} className={btn}>
          <FolderOpen className="h-[0.9rem] w-[0.9rem]" /> {tr('Browse Files')}
        </button>
        <button type="button" onClick={() => onAction(share, 'edit')} className={btn}>
          <Pencil className="h-[0.9rem] w-[0.9rem]" /> {tr('Edit')}
        </button>
        <button type="button" onClick={() => onAction(share, 'toggle')} className={btn}>
          {share.enabled ? <Ban className="h-[0.9rem] w-[0.9rem]" /> : <CirclePlay className="h-[0.9rem] w-[0.9rem]" />} {share.enabled ? tr('Disable Share') : tr('Enable Share')}
        </button>
        <span />
        <button type="button" onClick={() => onAction(share, 'delete')} className="flex h-[2rem] items-center justify-center gap-[0.45rem] rounded-[0.4rem] border border-red/60 bg-red/20 text-[0.82rem] text-red hover:bg-red/30">
          <Trash2 className="h-[0.9rem] w-[0.9rem]" /> {tr('Delete Share')}
        </button>
      </div>
    </section>
  );
}
