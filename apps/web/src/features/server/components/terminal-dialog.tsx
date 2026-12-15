// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HostSystem } from '@servix/types';
import { Check, Copy, SquareTerminal } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useMe } from '@/features/profile/api/queries';
import { TerminalDialog as Shell } from '@/features/ai-agents/components/terminal-dialog';
import { t } from '@/lib/i18n';

/**
 * Terminal / SSH: a root shell in the browser (the server's owner only, recorded in the audit log),
 * and ready-to-copy SSH commands.
 */
export function TerminalDialog({ system, onClose }: { system: HostSystem; onClose: () => void }) {
  const { activeServer, isRemote, hasScope } = useActiveServer();
  const [copied, setCopied] = useState<string | null>(null);
  const [shell, setShell] = useState(false);
  const canManage =
    (useMe().data?.permissions.includes('server:manage') ?? false) &&
    (!isRemote || (activeServer.supportsRemoteAdmin && hasScope('terminal:access')));
  if (shell) return <Shell title={t('Server terminal')} subtitle={t('A root shell on {hostname}.', { hostname: system.hostname })} mode="shell" onClose={onClose} />;
  const hosts = [system.primaryIp, system.domain ? `${system.hostname}.${system.domain}` : null].filter((h): h is string => !!h);
  const commands = hosts.map((h) => `ssh root@${h}`);
  return (
    <Dialog title={t('Terminal / SSH')} subtitle={`${system.hostname} · ${system.osName}`} width="36rem" onClose={onClose}>
      {canManage && (
        <div className="mb-[1rem] rounded-[0.5rem] border border-line-strong bg-[#07152a] p-[0.8rem]">
          <button type="button" onClick={() => setShell(true)} className="flex h-[2.4rem] w-full items-center justify-center gap-[0.5rem] rounded-[0.4rem] bg-brand-deep text-[0.86rem] font-medium text-white hover:bg-brand">
            <SquareTerminal className="h-[1rem] w-[1rem]" /> {t('Open terminal in the browser')}
          </button>
        </div>
      )}
      <p className="text-[0.84rem] text-ink-2">{t('Connect from your computer with any SSH client:')}</p>
      <ul className="mt-[0.7rem] space-y-[0.5rem]">
        {commands.map((c) => (
          <li key={c} className="flex items-center gap-[0.6rem]">
            <code className="flex-1 rounded-[0.4rem] border border-line-strong bg-[#020b18] px-[0.75rem] py-[0.5rem] font-mono text-[0.82rem] text-green">{c}</code>
            <button
              type="button"
              aria-label={t('Copy {c}', { c })}
              onClick={() => {
                void navigator.clipboard.writeText(c);
                setCopied(c);
              }}
              className="flex h-[2.2rem] w-[2.2rem] items-center justify-center rounded-[0.4rem] border border-line-strong text-ink hover:border-brand/60"
            >
              {copied === c ? <Check className="h-[1rem] w-[1rem] text-green" /> : <Copy className="h-[1rem] w-[1rem]" />}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-[1rem] text-[0.76rem] text-muted">{t('Recent SSH logins and failed attempts are listed under Recent Server Activity.')}</p>
    </Dialog>
  );
}
