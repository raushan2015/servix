// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { MemberWithPassword } from '@servix/types';
import { Button } from '@servix/ui';
import { Check, Copy, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { t } from '@/lib/i18n';

/** A person's first (or new) password, shown exactly once, for the administrator to hand over. */
export function MemberPasswordDialog({ member, onClose }: { member: MemberWithPassword; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(member.password);
    setCopied(true);
  }
  return (
    <Dialog
      title={t('Password for {name}', { name: member.name })}
      subtitle={member.email}
      onClose={onClose}
      footer={
        <Button variant="solid" onClick={onClose} className="h-[2.3rem] px-[1.2rem]">
          {t('Done')}
        </Button>
      }
    >
      <p className="flex items-start gap-[0.5rem] rounded-[0.4rem] border border-amber/30 bg-amber/10 px-[0.8rem] py-[0.6rem] text-[0.82rem] text-amber">
        <TriangleAlert className="mt-[0.1rem] h-[1rem] w-[1rem] shrink-0" /> {t('Give them this password now — it will not be shown again. They change it under Profile › Security after signing in.')}
      </p>
      <div className="mt-[1rem] flex items-center gap-[0.6rem]">
        <code data-autofocus tabIndex={-1} className="min-w-0 flex-1 truncate rounded-[0.4rem] border border-line-strong bg-field px-[0.75rem] py-[0.55rem] font-mono text-[0.82rem] text-ink">
          {member.password}
        </code>
        <Button onClick={copy} className="h-[2.3rem] px-[0.9rem]">
          {copied ? <Check className="h-[1rem] w-[1rem] text-green" /> : <Copy className="h-[1rem] w-[1rem]" />} {copied ? t('Copied') : t('Copy')}
        </Button>
      </div>
    </Dialog>
  );
}
