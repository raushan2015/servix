// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Button } from '@servix/ui';
import { Check, Copy, Link2 } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { SelectInput } from '@/components/form/fields';
import { useRevokeFileShare } from '../../api/actions/use-revoke-file-share';
import { useShareFile } from '../../api/actions/use-share-file';
import { useFileShares } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Create an expiring public download link (password step-up; recorded in the audit log), and take back the ones that still work. */
export function ShareDialog({ path, name, onClose }: { path: string; name: string; onClose: () => void }) {
  const share = useShareFile();
  const links = useFileShares();
  const revoke = useRevokeFileShare();
  const [hours, setHours] = useState(24);
  const [copied, setCopied] = useState(false);
  const link = share.data ? `${window.location.origin}${share.data.url}` : null;
  return (
    <Dialog title={t('Share {name}', { name })} subtitle={t('Anyone with the link can download this file until it expires.')} width="32rem" onClose={onClose} footer={<Button onClick={onClose} className="h-[2.3rem] px-[1rem]">{t('Close')}</Button>}>
      {link ? (
        <div>
          <div className="flex items-center gap-[0.5rem]">
            <code className="min-w-0 flex-1 truncate rounded-[0.35rem] border border-line-strong bg-field px-[0.6rem] py-[0.45rem] text-[0.76rem] text-ink">{link}</code>
            <Button
              onClick={() => {
                void navigator.clipboard.writeText(link);
                setCopied(true);
              }}
              className="h-[2.2rem] px-[0.8rem]"
            >
              {copied ? <Check className="h-[1rem] w-[1rem] text-green" /> : <Copy className="h-[1rem] w-[1rem]" />}
            </Button>
          </div>
          <p className="mt-[0.5rem] text-[0.76rem] text-ink-2">
            {share.data!.expiresAt ? t('Expires {v1}.', { v1: new Date(share.data!.expiresAt).toLocaleString() }) : t('No expiry')}
          </p>
        </div>
      ) : (
        <div className="flex items-end gap-[0.6rem]">
          <label htmlFor="share-hours" className="flex-1 text-[0.8rem] text-ink-2">
            {t('Link valid for')}
            <SelectInput id="share-hours" value={hours} onChange={(e) => setHours(Number(e.target.value))} className="mt-[0.3rem]">
              <option value={1}>{t('1 hour')}</option>
              <option value={24}>{t('24 hours')}</option>
              <option value={168}>{t('7 days')}</option>
              <option value={0}>{t('No expiry')}</option>
            </SelectInput>
          </label>
          <Button variant="solid" disabled={share.isPending} onClick={() => share.mutate({ path, hours })} className="h-[2.35rem] px-[1rem]">
            <Link2 className="h-[1rem] w-[1rem]" /> {share.isPending ? t('Creating…') : t('Create link')}
          </Button>
        </div>
      )}
      {share.error && share.error.message !== 'Cancelled' && <p className="mt-[0.5rem] text-[0.78rem] text-red">{share.error.message}</p>}
      {!!links.data?.length && (
        <div className="mt-[1.1rem] border-t border-line pt-[0.8rem]">
          <p className="text-[0.8rem] font-medium text-ink">{t('Links that still work')}</p>
          <ul className="scrollbar-thin mt-[0.5rem] max-h-[11rem] space-y-[0.45rem] overflow-y-auto">
            {links.data.map((l) => (
              <li key={l.id} className="flex items-center gap-[0.6rem]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-mono text-[0.76rem] text-ink" title={l.path}>
                    {l.path}
                  </span>
                  <span className="block truncate text-[0.7rem] text-ink-2">
                    {l.expiresAt
                      ? l.createdBy
                        ? t('{name} · ends {when}', { name: l.createdBy, when: new Date(l.expiresAt).toLocaleString() })
                        : t('ends {when}', { when: new Date(l.expiresAt).toLocaleString() })
                      : l.createdBy
                        ? `${l.createdBy} · ${t('No expiry')}`
                        : t('No expiry')}
                  </span>
                </span>
                <Button disabled={revoke.isPending} onClick={() => revoke.mutate(l.id)} className="h-[1.9rem] shrink-0 px-[0.7rem] text-[0.76rem]">
                  {t('Take back')}
                </Button>
              </li>
            ))}
          </ul>
          {revoke.error && <p className="mt-[0.5rem] text-[0.78rem] text-red">{revoke.error.message}</p>}
        </div>
      )}
    </Dialog>
  );
}
