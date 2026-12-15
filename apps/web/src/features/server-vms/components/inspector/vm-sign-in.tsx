// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useVmLogin } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Who signs in to a VM Servix installed by itself, and — when asked for — the password it was installed with. */
export function VmSignIn({ name, users }: { name: string; users: string[] }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const login = useVmLogin(name, shown);
  const password = login.data?.login?.password;
  const icon = 'h-[0.8rem] w-[0.8rem]';
  const button = 'inline-flex shrink-0 items-center gap-[0.25rem] text-[0.7rem] text-link hover:underline';
  const copy = async () => {
    if (password == null) return;
    await navigator.clipboard.writeText(password).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div>
      <p className="text-[0.68rem] leading-[0.95rem] text-ink-2">{t('Sign in')}</p>
      <p className="flex min-w-0 flex-wrap items-center gap-x-[0.5rem] text-[0.74rem] leading-[1rem] text-white" title={t('As set when Servix installed this VM. A password changed inside the VM is not known here.')}>
        <span>{users.join(' / ')}</span>
        {shown && password != null && <code className="select-all rounded-[0.2rem] bg-panel-3/70 px-[0.3rem] break-all">{password}</code>}
        {shown && password != null && (
          <button type="button" onClick={copy} aria-label={t('Copy the password')} className={button}>
            {copied ? <Check className={icon} /> : <Copy className={icon} />}
          </button>
        )}
        {shown && login.isError && <span className="text-[0.7rem] text-amber">{t('Only those who may manage the server see the password.')}</span>}
        <button type="button" onClick={() => setShown((v) => !v)} className={button}>
          {shown ? <EyeOff className={icon} /> : <Eye className={icon} />} {shown ? t('Hide') : login.isFetching ? t('Loading…') : t('Show password')}
        </button>
      </p>
    </div>
  );
}
