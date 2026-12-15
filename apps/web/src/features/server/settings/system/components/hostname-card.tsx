// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { hostnameSchema, domainSchema } from '@servix/validation';
import { SquareTerminal } from 'lucide-react';
import { useState, type Ref } from 'react';
import { Toggle } from '@/components/form/toggle';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

const field = 'h-[2.2rem] min-w-0 flex-1 rounded-[0.35rem] border bg-[#071528] px-[0.7rem] text-[0.84rem] text-white disabled:text-ink';

/** Hostname, domain and the prompt switch; each field keeps its own edit until applied. */
export function HostnameCard({ hostname, domain, prompt, canManage, busy, inputRef, onHostname, onDomain, onPrompt }: { hostname: string; domain: string; prompt: boolean; canManage: boolean; busy: 'hostname' | 'domain' | 'prompt' | null; inputRef: Ref<HTMLInputElement>; onHostname: (v: string) => void; onDomain: (v: string) => void; onPrompt: (v: boolean) => void }) {
  const [host, setHost] = useState({ base: hostname, value: hostname });
  const [dom, setDom] = useState({ base: domain, value: domain });
  const h = host.base === hostname ? host.value : hostname;
  const d = dom.base === domain ? dom.value : domain;
  const hOk = hostnameSchema.safeParse({ hostname: h });
  const dOk = domainSchema.safeParse({ domain: d });
  return (
    <Panel icon={SquareTerminal} title={t('Hostname & Identity')} tight>
      <div className="mx-[0.8rem] mt-[0.55rem] mb-[0.6rem] flex min-h-0 flex-1 flex-col">
        <label htmlFor="sys-hostname" className="text-[0.78rem] text-white">
          {t('Hostname')}
        </label>
        <div className="mt-[0.3rem] flex gap-[0.4rem]">
          <input id="sys-hostname" ref={inputRef} value={h} disabled={!canManage} aria-invalid={!hOk.success} onChange={(e) => setHost({ base: hostname, value: e.target.value })} className={`${field} ${hOk.success ? 'border-line-strong' : 'border-red'}`} />
          <Btn variant="primary" size="md" className="!h-[2.2rem] w-[3.9rem]" disabled={!canManage || !hOk.success || h === hostname || busy === 'hostname'} onClick={() => onHostname(h.trim().toLowerCase())}>
            {busy === 'hostname' ? '…' : t('Apply')}
          </Btn>
        </div>
        {!hOk.success && <p className="mt-[0.15rem] text-[0.66rem] text-red">{hOk.error.issues[0]?.message}</p>}
        <label htmlFor="sys-domain" className="mt-[0.7rem] text-[0.78rem] text-white">
          {t('Domain Name (optional)')}
        </label>
        <div className="mt-[0.3rem] flex gap-[0.4rem]">
          <input id="sys-domain" value={d} disabled={!canManage} placeholder={t('e.g. home.lan')} aria-invalid={!dOk.success} onChange={(e) => setDom({ base: domain, value: e.target.value })} className={`${field} ${dOk.success ? 'border-line-strong' : 'border-red'}`} />
          <Btn size="md" className="!h-[2.2rem] w-[3.9rem]" disabled={!canManage || !dOk.success || d === domain || busy === 'domain'} onClick={() => onDomain(d.trim().toLowerCase())}>
            {busy === 'domain' ? '…' : t('Apply')}
          </Btn>
        </div>
        <div className="mt-auto flex items-center gap-[0.8rem] border-t border-line-soft pt-[0.7rem]">
          <span className="relative h-[1.1rem] w-[2rem] shrink-0 rounded-full border border-line-strong bg-field" aria-hidden>
            <span className="absolute top-[0.12rem] left-[0.15rem] h-[0.8rem] w-[0.8rem] rounded-full bg-ink-2" />
          </span>
          <span className="min-w-0 flex-1 leading-[1rem]">
            <span className="block text-[0.76rem] text-white">{t('Show hostname in terminal prompt')}</span>
            <span className="block text-[0.66rem] text-ink-2">{t('Display hostname in command line prompt')}</span>
          </span>
          <Toggle checked={prompt} disabled={!canManage || busy === 'prompt'} onChange={onPrompt} label={t('Show hostname in terminal prompt')} />
        </div>
      </div>
    </Panel>
  );
}
