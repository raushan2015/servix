// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatCommandPolicy, ChatModelProvider, ChatModelRef } from '@servix/types';
import { CHAT_MAX_ATTACHMENT_BYTES, CHAT_MAX_ATTACHMENTS } from '@servix/validation';
import { Bot, ChevronDown, Paperclip, Send, ShieldAlert, ShieldCheck, Square, X } from 'lucide-react';
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import { useActiveServer } from '@/features/connect/active-server-context';
import { POLICIES } from '../chat-policy';
import { formatAttachmentSize } from './chat-attachments';
import { ChatPopover, menuItem } from './chat-popover';
import { t as tr } from '@/lib/i18n';

const SEND_KEY = 'servix.chat.enterSends';
/** Where versions before 1.0.314 kept it. */
const OLD_SEND_KEY = 'techshan.chat.enterSends';

function readPref(): boolean {
  try {
    return (localStorage.getItem(SEND_KEY) ?? localStorage.getItem(OLD_SEND_KEY)) !== '0';
  } catch {
    return true;
  }
}

const IMAGE_THUMB_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/bmp']);

interface QueuedPreviewFile {
  file: File;
  thumbUrl: string | null;
}

/** Message box: what to do on the server, image/file attachments, who answers (AI agent and model), how much it may do without asking, Send — or Stop while it answers. */
export function ChatComposer({
  model,
  providers,
  policy,
  answering,
  sending,
  onSend,
  onStop,
  onModel,
  onPolicy,
}: {
  model: ChatModelRef | null;
  providers: ChatModelProvider[];
  policy: ChatCommandPolicy | undefined;
  /** An answer is being written: Send becomes Stop. */
  answering: boolean;
  sending: boolean;
  onSend: (input: { content: string; files: File[] }) => Promise<unknown>;
  onStop: () => void;
  onModel: (m: { tool: string; model: string } | null) => void;
  onPolicy: (p: ChatCommandPolicy) => void;
}) {
  const { isRemote } = useActiveServer();
  const [text, setText] = useState('');
  const [queued, setQueued] = useState<QueuedPreviewFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [enterSends] = useState(readPref);
  const box = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const activeUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = activeUrlsRef.current;
    return () => {
      for (const u of urls) URL.revokeObjectURL(u);
      urls.clear();
    };
  }, []);

  const addFiles = (incoming: File[]) => {
    if (!incoming.length) return;
    if (isRemote) {
      setNote(tr('Uploading local files to AI Chat is only available on the local server.'));
      return;
    }
    setNote(null);
    const tooLarge = incoming.find((f) => f.size > CHAT_MAX_ATTACHMENT_BYTES);
    if (tooLarge) {
      setNote(tr('"{name}" exceeds the {max} limit.', { name: tooLarge.name, max: formatAttachmentSize(CHAT_MAX_ATTACHMENT_BYTES) }));
      return;
    }
    setQueued((prev) => {
      const merged = [...prev];
      for (const f of incoming) {
        if (merged.length >= CHAT_MAX_ATTACHMENTS) {
          setNote(tr('Up to {count} files can be attached per message.', { count: CHAT_MAX_ATTACHMENTS }));
          break;
        }
        if (merged.some((e) => e.file.name === f.name && e.file.size === f.size && e.file.lastModified === f.lastModified)) continue;
        const thumbUrl = IMAGE_THUMB_MIMES.has(f.type.toLowerCase()) ? URL.createObjectURL(f) : null;
        if (thumbUrl) activeUrlsRef.current.add(thumbUrl);
        merged.push({ file: f, thumbUrl });
      }
      return merged;
    });
  };

  const removeQueuedAt = (index: number) => {
    setQueued((prev) => {
      const removed = prev[index];
      if (removed?.thumbUrl) {
        URL.revokeObjectURL(removed.thumbUrl);
        activeUrlsRef.current.delete(removed.thumbUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const send = async () => {
    const content = text.trim();
    if ((!content && !queued.length) || sending || answering) return;
    setNote(null);
    try {
      await onSend({ content, files: queued.map((q) => q.file) });
      setText('');
      for (const q of queued) {
        if (q.thumbUrl) {
          URL.revokeObjectURL(q.thumbUrl);
          activeUrlsRef.current.delete(q.thumbUrl);
        }
      }
      setQueued([]);
    } catch (e) {
      setNote(e instanceof Error ? e.message : tr('Could not send'));
    }
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    if (e.ctrlKey || e.metaKey || (enterSends && !e.shiftKey)) {
      e.preventDefault();
      void send();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedFiles = [...(e.clipboardData?.files ?? [])];
    if (!pastedFiles.length) return;
    const named = pastedFiles.map((f, idx) => {
      if (f.name && f.name !== 'image.png' && f.name !== 'blob') return f;
      const ext = f.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png';
      return new File([f], `screenshot-${Date.now()}-${idx + 1}.${ext}`, { type: f.type || 'image/png', lastModified: f.lastModified });
    });
    addFiles(named);
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer?.types.includes('Files')) {
      e.preventDefault();
      setDragging(true);
    }
  };

  const onDragLeave = () => setDragging(false);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    setDragging(false);
    const dropped = [...(e.dataTransfer?.files ?? [])];
    if (!dropped.length) return;
    e.preventDefault();
    addFiles(dropped);
  };

  const tool = 'flex h-[2.25rem] items-center justify-center rounded-[0.4rem] border border-line bg-[#0a1a30] text-ink-2 hover:border-brand/50 hover:text-white';
  const current = POLICIES.find((p) => p.id === policy);
  const free = policy === 'never_ask';
  const canSend = Boolean(text.trim() || queued.length > 0);
  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`shrink-0 rounded-[0.6rem] border bg-[#07152a] shadow-[0_0_1.2rem_rgba(30,107,255,0.18)] transition-colors ${dragging ? 'border-brand-2 bg-[#0a2040]' : 'border-brand/70'}`}
    >
      {queued.length > 0 && (
        <div className="flex flex-wrap gap-[0.45rem] border-b border-line px-[0.7rem] py-[0.55rem]">
          {queued.map(({ file, thumbUrl }, idx) => (
            <div key={`${file.name}-${file.size}-${file.lastModified}-${idx}`} className="flex max-w-[15rem] items-center gap-[0.45rem] rounded-[0.4rem] border border-line-strong bg-[#0a1a30] px-[0.5rem] py-[0.3rem] text-[0.76rem]">
              {thumbUrl ? (
                <img src={thumbUrl} alt={file.name} className="h-[1.8rem] w-[1.8rem] shrink-0 rounded-[0.25rem] object-cover" />
              ) : (
                <Paperclip className="h-[0.85rem] w-[0.85rem] shrink-0 text-brand-2" />
              )}
              <div className="min-w-0 flex-1">
                <span className="block truncate text-ink">{file.name}</span>
                <span className="block text-[0.66rem] text-muted">{formatAttachmentSize(file.size)}</span>
              </div>
              <button
                type="button"
                aria-label={tr('Remove {name}', { name: file.name })}
                onClick={() => removeQueuedAt(idx)}
                className="shrink-0 text-ink-2 hover:text-white"
              >
                <X className="h-[0.85rem] w-[0.85rem]" />
              </button>
            </div>
          ))}
        </div>
      )}
      <textarea
        ref={box}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
        onPaste={onPaste}
        rows={2}
        aria-label={tr('What should be done on the server?')}
        placeholder={tr('What should be done on the server? Drop or paste images and files, or write a prompt (Enter to send)')}
        className="block max-h-[9rem] min-h-[2.9rem] w-full resize-none bg-transparent px-[0.85rem] pt-[0.6rem] text-[0.88rem] text-ink outline-none placeholder:text-muted"
        style={{ fieldSizing: 'content' } as React.CSSProperties}
      />
      {note && <p className="px-[0.85rem] text-[0.74rem] text-amber">{note}</p>}
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          addFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-center gap-[0.45rem] px-[0.6rem] pt-[0.3rem] pb-[0.55rem]">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={sending || answering || isRemote}
          title={isRemote ? tr('Uploading local files to AI Chat is only available on the local server.') : undefined}
          aria-label={tr('Attach images or files')}
          className={`${tool} gap-[0.4rem] px-[0.7rem] text-[0.8rem] disabled:opacity-60`}
        >
          <Paperclip className="h-[0.95rem] w-[0.95rem] shrink-0" />
          <span className="max-sm:hidden">{tr('Attach')}</span>
        </button>
        <ChatPopover
          up
          width="19rem"
          trigger={({ open, toggle }) => (
            <button type="button" aria-expanded={open} aria-label={tr('Who answers')} onClick={toggle} className={`${tool} max-w-[16rem] gap-[0.45rem] px-[0.7rem] text-[0.8rem]`}>
              <Bot className="h-[0.95rem] w-[0.95rem] shrink-0" />
              <span className="truncate">{model?.name ?? (providers[0] ? tr('{name} (plan default)', { name: providers[0].name }) : tr('No AI agent signed in'))}</span>
              <ChevronDown className="h-[0.85rem] w-[0.85rem] shrink-0" />
            </button>
          )}
        >
          {(close) =>
            providers.length ? (
              <div className="scrollbar-thin max-h-[20rem] overflow-y-auto">
                {providers.map((p) => (
                  <div key={p.tool}>
                    <p className="px-[0.7rem] pt-[0.45rem] pb-[0.15rem] text-[0.66rem] font-semibold tracking-[0.06em] text-muted uppercase">{p.name}</p>
                    {p.models.map((m) => (
                      <button key={m.id} type="button" role="menuitemradio" aria-checked={model?.tool === p.tool && model.id === m.id} className={menuItem} onClick={() => (onModel({ tool: p.tool, model: m.id }), close())}>
                        <span className="w-[0.8rem] shrink-0">{model?.tool === p.tool && model.id === m.id ? '✓' : ''}</span>
                        <span className="truncate">{m.name}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <p className="px-[0.7rem] py-[0.6rem] text-[0.8rem] text-ink-2">{tr('Install an AI agent and sign in under AI › AI Agents: it then answers here.')}</p>
            )
          }
        </ChatPopover>
        <ChatPopover
          up
          width="24rem"
          trigger={({ open, toggle }) => (
            <button type="button" aria-expanded={open} aria-label={tr('What the assistant may do without asking')} onClick={toggle} className={`${tool} gap-[0.45rem] px-[0.7rem] text-[0.8rem] ${free ? '!border-amber/60 !text-amber' : ''}`}>
              {free ? <ShieldAlert className="h-[0.95rem] w-[0.95rem]" /> : <ShieldCheck className="h-[0.95rem] w-[0.95rem]" />}
              <span className="truncate">{current?.short ?? '…'}</span>
              <ChevronDown className="h-[0.85rem] w-[0.85rem]" />
            </button>
          )}
        >
          {(close) =>
            POLICIES.map((p) => (
              <button key={p.id} type="button" role="menuitemradio" aria-checked={policy === p.id} className={`${menuItem} !items-start`} onClick={() => (onPolicy(p.id), close())}>
                <span className="w-[0.8rem] shrink-0">{policy === p.id ? '✓' : ''}</span>
                <span>
                  <span className={`block ${p.id === 'never_ask' ? 'text-amber' : 'text-white'}`}>{p.label}</span>
                  <span className="mt-[0.1rem] block text-[0.72rem] leading-[1.02rem] text-ink-2">{p.about}</span>
                </span>
              </button>
            ))
          }
        </ChatPopover>
        <div className="ml-auto flex h-[2.25rem]">
          {answering ? (
            <button type="button" onClick={onStop} className="flex items-center gap-[0.45rem] rounded-[0.4rem] border border-red/60 bg-red/10 px-[0.95rem] text-[0.86rem] font-medium text-red hover:bg-red/20">
              <Square className="h-[0.8rem] w-[0.8rem]" fill="currentColor" /> {tr('Stop')}
            </button>
          ) : (
            <button type="button" onClick={() => void send()} disabled={sending || !canSend} className="flex items-center gap-[0.45rem] rounded-[0.4rem] bg-brand-deep px-[0.95rem] text-[0.86rem] font-medium text-white hover:bg-brand disabled:opacity-60">
              <Send className="h-[0.95rem] w-[0.95rem]" /> {sending ? (queued.length ? tr('Uploading…') : tr('Sending…')) : tr('Send')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
