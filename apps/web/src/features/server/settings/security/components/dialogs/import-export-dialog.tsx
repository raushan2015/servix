// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BannedIp, FirewallRule } from '@servix/types';
import { Button } from '@servix/ui';
import { isIPv4, isIPv6 } from '@servix/validation';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextArea } from '@/components/form/fields';
import { downloadText } from '../../../settings-format';
import { useBanIp } from '../../api/actions/use-ban-ip';
import { t } from '@/lib/i18n';

/** Export the allow/block lists as CSV; import addresses to ban (Fail2ban) in one go. */
export function ImportExportDialog({ rules, bans, fail2ban, onDone, onClose }: { rules: FirewallRule[]; bans: BannedIp[]; fail2ban: boolean; onDone: (msg: string) => void; onClose: () => void }) {
  const ban = useBanIp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const ips = [...new Set(text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean))];
  const badOnes = ips.filter((i) => !isIPv4(i) && !isIPv6(i));
  const exportCsv = () => {
    const rows = [...rules.filter((r) => r.source).map((r) => [r.source!, r.action, 'firewall', r.description]), ...bans.map((b) => [b.ip, 'ban', `fail2ban:${b.jail}`, b.expiresAt ?? 'permanent'])];
    downloadText(`ip-access-${new Date().toISOString().slice(0, 10)}.csv`, `${['address,action,source,note', ...rows.map((r) => r.map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))].join('\n')}\n`, 'text/csv');
  };
  const run = async () => {
    setBusy(true);
    let n = 0;
    for (const ip of ips) {
      try {
        await ban.mutateAsync({ ip });
        n++;
      } catch (e) {
        if (e instanceof Error && e.message === 'Cancelled') break;
      }
    }
    setBusy(false);
    onDone(`Banned ${n} of ${ips.length} addresses.`);
    onClose();
  };
  return (
    <Dialog
      title={t('Import / Export IP Addresses')}
      width="34rem"
      onClose={onClose}
      footer={
        <>
          <Button onClick={exportCsv} className="h-[2.3rem] px-[1rem]">
            {t('Export CSV')}
          </Button>
          <Button variant="solid" disabled={busy || !fail2ban || !ips.length || badOnes.length > 0} onClick={() => void run()} className="h-[2.3rem] px-[1.2rem]">
            {busy ? t('Banning…') : t('Ban {v1} address{v2}', { v1: ips.length || '', v2: ips.length === 1 ? '' : 'es' })}
          </Button>
        </>
      }
    >
      <Field label={t('Addresses to ban (Fail2ban)')} hint={fail2ban ? t('One per line or separated by spaces/commas.') : t('Fail2ban is not running.')} error={badOnes.length ? `Not an address: ${badOnes.slice(0, 3).join(', ')}` : undefined}>
        <TextArea data-autofocus value={text} onChange={(e) => setText(e.target.value)} className="min-h-[8rem] font-mono text-[0.75rem]" placeholder={'203.0.113.10\n198.51.100.25'} />
      </Field>
    </Dialog>
  );
}
