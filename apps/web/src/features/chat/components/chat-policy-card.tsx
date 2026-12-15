// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { SectionCard } from '@/features/settings/sections/section-card';
import { useSetChatPolicy } from '../api/actions/use-set-chat-policy';
import { useChatPolicy } from '../api/queries';
import { POLICIES } from '../chat-policy';
import { t } from '@/lib/i18n';

/** Settings › Security Policies: how much AI Chat may do on the server without asking first. The same choice is in the chat itself. */
export function ChatPolicyCard() {
  const { data } = useChatPolicy();
  const set = useSetChatPolicy();
  return (
    <SectionCard title={t('AI Chat: commands on the server')}>
      <p className="text-[0.82rem] text-ink-2">{t('The assistant of AI Chat runs commands on this server as root — from the page and from Telegram. Choose how much it may do without asking you first. A command is judged by how it reads, which is all there is to go by; every command that runs is written to the Audit Logs.')}</p>
      <div className="mt-[0.8rem] space-y-[0.5rem]" role="radiogroup" aria-label={t('What AI Chat may do without asking')}>
        {POLICIES.map((p) => {
          const on = data?.policy === p.id;
          return (
            <label key={p.id} className={`flex cursor-pointer items-start gap-[0.65rem] rounded-[0.5rem] border px-[0.8rem] py-[0.6rem] ${on ? (p.id === 'never_ask' ? 'border-amber/60 bg-amber/5' : 'border-brand bg-[#0a2142]') : 'border-line hover:border-line-strong'}`}>
              <input type="radio" name="chat-policy" className="mt-[0.25rem]" checked={on} disabled={!data || set.isPending} onChange={() => set.mutate(p.id)} />
              <span>
                <span className="block text-[0.86rem] font-medium text-white">{p.label}</span>
                <span className="mt-[0.15rem] block text-[0.76rem] leading-[1.1rem] text-ink-2">{p.about}</span>
              </span>
            </label>
          );
        })}
      </div>
      {set.isError && <p className="mt-[0.6rem] text-[0.78rem] text-red">{set.error.message}</p>}
    </SectionCard>
  );
}
