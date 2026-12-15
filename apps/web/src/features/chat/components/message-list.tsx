// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatMessageItem } from '@servix/types';
import { Bot, LoaderCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Avatar } from '@/components/shell/avatar';
import type { ShellUser } from '@/components/shell/types';
import { ChatActivityList, activityLabel } from './chat-activity';
import { ChatAttachments } from './chat-attachments';
import { ChatMarkdown } from './chat-markdown';
import { ChatStepRow } from './chat-step';
import { t } from '@/lib/i18n';

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/** The conversation: my messages on the right; the assistant's answers on the left, each with the commands it ran, in order, above what it says. */
export function MessageList({ chatId, messages, user, deciding, onDecide }: { chatId: string; messages: ChatMessageItem[]; user: ShellUser; deciding: boolean; onDecide: (messageId: string, stepId: string, allow: boolean) => void }) {
  const end = useRef<HTMLDivElement>(null);
  const last = messages.at(-1);
  // Follows the conversation as it grows: a new message, more text, another command, new deliverables.
  const grown = `${messages.length}:${last?.content.length ?? 0}:${last?.steps.length ?? 0}:${last?.activities?.length ?? 0}:${last?.activities?.at(-1)?.state ?? ''}:${last?.attachments?.length ?? 0}:${last?.status ?? ''}`;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [grown]);

  return (
    <div className="scrollbar-thin min-h-0 flex-1 space-y-[1.1rem] overflow-y-auto pr-[0.3rem] pb-[0.6rem] max-lg:min-h-[50vh]">
      {messages.map((m) =>
        m.role === 'user' ? (
          <div key={m.id} className="flex justify-end gap-[0.8rem] pl-[3.4rem] max-lg:pl-[1rem]">
            <div className="flex min-w-0 flex-col items-end">
              <p className="text-[0.72rem] text-ink-2" suppressHydrationWarning>{clock(m.createdAt)}</p>
              <div className="mt-[0.3rem] max-w-full rounded-[0.6rem] rounded-tr-[0.2rem] border border-brand/50 bg-[#123a8a] px-[0.9rem] py-[0.6rem] text-[0.86rem] leading-[1.35rem] break-words whitespace-pre-wrap text-white">
                {m.content && <span>{m.content}</span>}
                <ChatAttachments chatId={chatId} attachments={m.attachments ?? []} sender="user" />
              </div>
            </div>
            <Avatar user={user} className="mt-[1.1rem] h-[2.3rem] w-[2.3rem] shrink-0 text-[0.8rem] max-lg:hidden" />
          </div>
        ) : (
          <div key={m.id} className="flex gap-[0.8rem] pr-[3.4rem] max-lg:pr-0">
            <span className="mt-[1.1rem] flex h-[2.3rem] w-[2.3rem] shrink-0 items-center justify-center rounded-full border border-line-strong bg-[#0a2142] text-brand-2 max-lg:hidden">
              <Bot className="h-[1.2rem] w-[1.2rem]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.72rem] text-ink-2" suppressHydrationWarning>
                {t('Assistant')}
                {m.model ? ` · ${m.model.replace('/default', '')}` : ''} · {clock(m.createdAt)}
              </p>
              <div className={`mt-[0.3rem] rounded-[0.6rem] rounded-tl-[0.2rem] border px-[0.9rem] py-[0.65rem] ${m.status === 'failed' ? 'border-red/40 bg-red/5' : 'border-line bg-panel'}`}>
                <ChatActivityList activities={m.activities ?? []} pending={m.status === 'pending'} />
                {m.steps.length > 0 && (
                  <div className="mb-[0.6rem] space-y-[0.35rem]">
                    {m.steps.map((s) => (
                      <ChatStepRow key={s.id} step={s} deciding={deciding} onDecide={m.status === 'pending' ? undefined : (allow) => onDecide(m.id, s.id, allow)} />
                    ))}
                    {m.status !== 'pending' && m.steps.filter((s) => s.state === 'waiting').length > 1 && (
                      <div className="flex gap-[0.5rem] pt-[0.15rem]">
                        <button type="button" disabled={deciding} onClick={() => onDecide(m.id, 'all', true)} className="h-[1.8rem] rounded-[0.35rem] bg-brand-deep px-[0.75rem] text-[0.76rem] font-medium text-white hover:bg-brand disabled:opacity-60">
                          {t('Run all')}
                        </button>
                        <button type="button" disabled={deciding} onClick={() => onDecide(m.id, 'all', false)} className="h-[1.8rem] rounded-[0.35rem] border border-line-strong px-[0.75rem] text-[0.76rem] text-ink hover:border-red/60 hover:text-red disabled:opacity-60">
                          {t('Run none')}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {m.content && <ChatMarkdown text={m.content} />}
                <ChatAttachments chatId={chatId} attachments={m.attachments ?? []} sender="assistant" />
                {m.status === 'pending' && (() => {
                  const active = [...(m.activities ?? [])].reverse().find((a) => a.state === 'running');
                  const statusLabel = active
                    ? activityLabel(active)
                    : m.steps.some((s) => s.state === 'running')
                      ? t('Running a command on the server…')
                      : t('Working…');
                  return (
                    <p className={`flex items-center gap-[0.45rem] text-[0.78rem] text-ink-2 ${m.content ? 'mt-[0.5rem]' : ''}`}>
                      <LoaderCircle className="h-[0.9rem] w-[0.9rem] shrink-0 animate-spin text-brand-2" />
                      <span className="min-w-0 truncate">{statusLabel}</span>
                    </p>
                  );
                })()}
              </div>
            </div>
          </div>
        ),
      )}
      <div ref={end} />
    </div>
  );
}
