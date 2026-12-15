// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatListItem } from '@servix/types';
import { Bot, Send } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { SimpleInputDialog } from '@/components/form/simple-input-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useMe } from '@/features/profile/api/queries';
import { useNow } from '@/lib/use-now';
import { useServerApi } from '@/lib/use-server-api';
import { useArchiveChat } from './api/actions/use-archive-chat';
import { useCreateChat } from './api/actions/use-create-chat';
import { useDecideChatStep } from './api/actions/use-decide-chat-step';
import { useSendChatMessage } from './api/actions/use-send-chat-message';
import { useSetChatPolicy } from './api/actions/use-set-chat-policy';
import { useStopChatReply } from './api/actions/use-stop-chat-reply';
import { useUpdateChat } from './api/actions/use-update-chat';
import { useChat, useChatModels, useChatPolicy, useChats } from './api/queries';
import { ChatComposer } from './components/chat-composer';
import { ChatList } from './components/chat-list';
import { MessageList } from './components/message-list';
import { t, tk } from '@/lib/i18n';

const EXAMPLES = [tk('Which containers are running, and how much memory does each use?'), tk('Stop all running Docker containers'), tk('How full are the disks, and what takes the most space?'), tk('Is anything failing? Check the services and the last hour of the system log.')];

/** AI Chat: my conversations | the conversation — what I ask is done on the server, and each command shows as it runs. */
export function ChatView() {
  const { activeId } = useActiveServer();
  const router = useRouter();
  const pathname = usePathname();
  const chatParam = useSearchParams().get('chat');
  const prevServerRef = useRef(activeId);

  useEffect(() => {
    if (prevServerRef.current !== activeId) {
      prevServerRef.current = activeId;
      if (chatParam) router.replace(pathname, { scroll: false });
    }
  }, [activeId, chatParam, pathname, router]);

  return <ChatWorkspace key={activeId} />;
}

function ChatWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const chatParam = useSearchParams().get('chat');
  const { api } = useServerApi();
  const [search, setSearch] = useState('');
  const [renaming, setRenaming] = useState<ChatListItem | null>(null);
  const [archiving, setArchiving] = useState<ChatListItem | null>(null);
  const now = useNow()?.getTime() ?? 0;

  const me = useMe().data;
  const list = useChats(search.trim() || undefined);
  const chats = list.data ?? [];
  const models = useChatModels();
  const policy = useChatPolicy();
  const setPolicy = useSetChatPolicy();
  const create = useCreateChat();
  const archive = useArchiveChat();

  const go = (id: string | null) => router.replace(id ? `${pathname}?chat=${id}` : pathname, { scroll: false });
  // No chat picked: the latest one; none at all: a first, empty one.
  const started = useRef(false);
  useEffect(() => {
    if (chatParam || started.current || !list.isSuccess || search) return;
    started.current = true;
    if (chats[0]) go(chats[0].id);
    else void create.mutateAsync().then((c) => go(c.id));
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, when the list arrives
  }, [chatParam, list.isSuccess]);

  const chat = useChat(chatParam).data;
  const send = useSendChatMessage(chatParam ?? '');
  const stop = useStopChatReply(chatParam ?? '');
  const decide = useDecideChatStep(chatParam ?? '');
  const update = useUpdateChat(chatParam ?? '');
  const pending = chat?.messages.find((m) => m.status === 'pending');
  const user = { name: me?.user.name ?? '', email: me?.user.email ?? '', image: me?.user.image ?? null, title: me?.user.title ?? null, role: me?.role ?? '' };
  const noAgent = models.isSuccess && !models.data.length;

  return (
    <section className="flex min-h-0 gap-[0.8rem] pt-[0.4rem] max-lg:flex-col lg:col-span-2 lg:col-start-2 lg:row-span-2 lg:row-start-1">
      <ChatList
        chats={chats}
        selectedId={chatParam}
        search={search}
        now={now}
        creating={create.isPending}
        onSearch={setSearch}
        onSelect={go}
        onNew={() => void create.mutateAsync().then((c) => go(c.id))}
        onRename={setRenaming}
        onArchive={setArchiving}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col rounded-card border border-line bg-[#041020] p-[0.9rem]">
        <header className="mb-[0.7rem] flex shrink-0 items-center gap-[0.6rem] border-b border-line pb-[0.6rem]">
          <span className="flex h-[2.2rem] w-[2.2rem] shrink-0 items-center justify-center rounded-full border border-line-strong bg-[#0a2142] text-brand-2">
            <Bot className="h-[1.15rem] w-[1.15rem]" />
          </span>
          <div className="min-w-0">
            <h1 className="flex items-center gap-[0.4rem] truncate text-[1rem] font-semibold text-white">
              {chat?.channel === 'telegram' && <Send className="h-[0.85rem] w-[0.85rem] text-brand-2" />}
              {chat?.title ?? t('AI Chat')}
            </h1>
            <p className="truncate text-[0.74rem] text-ink-2">{chat?.channel === 'telegram' ? t('Held in Telegram — you can go on here or there.') : t('Ask for something to be done on this server. Each command shows here as it runs.')}</p>
          </div>
        </header>
        {noAgent && (
          <p className="mb-[0.7rem] shrink-0 rounded-[0.45rem] border border-amber/40 bg-amber/5 px-[0.8rem] py-[0.55rem] text-[0.8rem] text-ink">
            {t('No AI agent is signed in on this server yet, so nobody can answer.')}{' '}
            <Link href="/ai-agents" className="text-link hover:underline">
              {t('Install one and sign in under AI Agents')}
            </Link>
            .
          </p>
        )}
        {chat && !chat.messages.length ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[0.9rem] px-[1rem] text-center max-lg:py-[2rem]">
            <p className="max-w-[34rem] text-[0.92rem] text-ink">{t('Write what you want done on the server, in your own words. The assistant looks, acts, and reports back.')}</p>
            <div className="grid w-full max-w-[40rem] grid-cols-1 gap-[0.5rem] sm:grid-cols-2">
              {EXAMPLES.map((e) => (
                <button key={e} type="button" disabled={send.isPending || noAgent} onClick={() => send.mutate(t(e))} className="rounded-[0.5rem] border border-line bg-panel px-[0.8rem] py-[0.6rem] text-left text-[0.8rem] text-ink-2 hover:border-brand/60 hover:text-ink disabled:opacity-50">
                  {t(e)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <MessageList chatId={chatParam ?? ''} messages={chat?.messages ?? []} user={user} deciding={decide.isPending} onDecide={(messageId, stepId, allow) => decide.mutate({ messageId, stepId, allow })} />
        )}
        {decide.isError && <p className="mb-[0.4rem] shrink-0 text-[0.76rem] text-red">{decide.error.message}</p>}
        {chatParam && (
          <ChatComposer
            model={chat?.model ?? null}
            providers={models.data ?? []}
            policy={policy.data?.policy}
            answering={!!pending}
            sending={send.isPending}
            onSend={(input) => send.mutateAsync(input)}
            onStop={() => pending && stop.mutate(pending.id)}
            onModel={(model) => update.mutate({ model })}
            onPolicy={(p) => setPolicy.mutate(p)}
          />
        )}
      </div>
      {renaming && (
        <SimpleInputDialog
          title={t('Rename conversation')}
          label={t('Name')}
          placeholder={t('What this conversation is about')}
          initial={renaming.title}
          submit={t('Rename')}
          pending={t('Renaming…')}
          onSubmit={(title) =>
            api(`/chats/${renaming.id}`, {
              method: 'PATCH',
              body: JSON.stringify({ title }),
              targetResource: renaming.id,
              remoteActionLabel: 'Rename AI chat conversation',
            }).then(() => void list.refetch())
          }
          onClose={() => setRenaming(null)}
        />
      )}
      {archiving && (
        <ConfirmDialog
          title={t('Delete “{title}”?', { title: archiving.title })}
          body={t('The conversation and everything said in it are deleted for good. What was done on the server stays done, and stays in the Audit Logs.')}
          confirm={t('Delete')}
          onConfirm={() => archive.mutateAsync(archiving.id).then(() => archiving.id === chatParam && ((started.current = false), go(null)))}
          onClose={() => setArchiving(null)}
        />
      )}
    </section>
  );
}
