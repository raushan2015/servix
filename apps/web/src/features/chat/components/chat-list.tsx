// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatListItem } from '@servix/types';
import { MessageSquarePlus, Pencil, Search, Send, Trash2 } from 'lucide-react';
import { timeAgo } from '@/lib/format';
import { t } from '@/lib/i18n';

/** My conversations, the latest first; the one held in Telegram is marked. */
export function ChatList({
  chats,
  selectedId,
  search,
  now,
  creating,
  onSearch,
  onSelect,
  onNew,
  onRename,
  onArchive,
}: {
  chats: ChatListItem[];
  selectedId: string | null;
  search: string;
  now: number;
  creating: boolean;
  onSearch: (q: string) => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (chat: ChatListItem) => void;
  onArchive: (chat: ChatListItem) => void;
}) {
  return (
    <aside className="flex min-h-0 w-[17rem] shrink-0 flex-col rounded-card border border-line bg-panel p-[0.7rem] max-lg:max-h-[16rem] max-lg:w-full">
      <button type="button" disabled={creating} onClick={onNew} className="flex h-[2.3rem] shrink-0 items-center justify-center gap-[0.5rem] rounded-[0.4rem] bg-brand-deep text-[0.84rem] font-medium text-white hover:bg-brand disabled:opacity-60">
        <MessageSquarePlus className="h-[1rem] w-[1rem]" /> {t('New chat')}
      </button>
      <label className="relative mt-[0.6rem] shrink-0">
        <Search className="pointer-events-none absolute top-1/2 left-[0.6rem] h-[0.85rem] w-[0.85rem] -translate-y-1/2 text-ink-2" />
        <input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={t('Search conversations…')} aria-label={t('Search conversations')} className="h-[2.1rem] w-full rounded-[0.4rem] border border-line-strong bg-field pl-[1.9rem] text-[0.8rem] text-ink outline-none focus:border-brand" />
      </label>
      <ul className="scrollbar-thin mt-[0.6rem] min-h-0 flex-1 space-y-[0.2rem] overflow-y-auto">
        {chats.map((c) => {
          const on = c.id === selectedId;
          return (
            <li key={c.id} className={`group relative rounded-[0.4rem] ${on ? 'bg-[#0d2f66]' : 'hover:bg-white/5'}`}>
              <button type="button" onClick={() => onSelect(c.id)} aria-current={on ? 'true' : undefined} className="block w-full px-[0.6rem] py-[0.45rem] text-left">
                <span className="flex items-center gap-[0.35rem]">
                  {c.channel === 'telegram' && <Send className="h-[0.75rem] w-[0.75rem] shrink-0 text-brand-2" aria-label={t('Telegram')} />}
                  <span className="truncate text-[0.82rem] font-medium text-white">{c.title}</span>
                  <span className="ml-auto shrink-0 text-[0.64rem] text-muted group-hover:invisible" suppressHydrationWarning>{now ? timeAgo(c.lastMessageAt, now) : ''}</span>
                </span>
                <span className="mt-[0.1rem] block truncate text-[0.72rem] text-ink-2">{c.preview ?? t('No messages yet')}</span>
              </button>
              <span className="absolute top-[0.35rem] right-[0.35rem] hidden gap-[0.15rem] group-hover:flex">
                <button type="button" aria-label={t('Rename {title}', { title: c.title })} onClick={() => onRename(c)} className="flex h-[1.5rem] w-[1.5rem] items-center justify-center rounded-[0.3rem] bg-[#07152a] text-ink-2 hover:text-white">
                  <Pencil className="h-[0.75rem] w-[0.75rem]" />
                </button>
                <button type="button" aria-label={t('Delete {title}', { title: c.title })} onClick={() => onArchive(c)} className="flex h-[1.5rem] w-[1.5rem] items-center justify-center rounded-[0.3rem] bg-[#07152a] text-ink-2 hover:text-red">
                  <Trash2 className="h-[0.75rem] w-[0.75rem]" />
                </button>
              </span>
            </li>
          );
        })}
        {!chats.length && <li className="px-[0.6rem] py-[1rem] text-center text-[0.78rem] text-ink-2">{search ? t('Nothing found.') : t('No conversations yet.')}</li>}
      </ul>
    </aside>
  );
}
