// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PanelAddressSettings } from '@servix/types';
import { panelAddressSchema } from '@servix/validation';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Field, TextArea, TextInput } from '@/components/form/fields';
import { ApiError } from '@/lib/api';
import { useUpdatePanelAddress } from '../api/actions/use-update-panel-address';
import { usePanelAddress } from '../api/queries';
import { SectionCard } from './section-card';
import { ServerOwnerNote } from './server-owner-note';
import { t } from '@/lib/i18n';

const TITLE = 'Panel address';

/** General Settings › the address people open the panel at, for the whole install. */
export function PanelAddressCard() {
  const { data, error } = usePanelAddress();
  const [saved, setSaved] = useState(false);
  if (error) return <ServerOwnerNote title={TITLE} error={error} />;
  // Kept here: a save brings new data, and the form below starts again from it.
  return data ? <AddressForm key={JSON.stringify(data)} initial={data} saved={saved} setSaved={setSaved} /> : null;
}

function AddressForm({ initial, saved, setSaved }: { initial: PanelAddressSettings; saved: boolean; setSaved: (v: boolean) => void }) {
  const update = useUpdatePanelAddress();
  const [url, setUrl] = useState(initial.url);
  const [extra, setExtra] = useState(initial.extraOrigins.join('\n'));
  const [error, setError] = useState('');
  const here = typeof window === 'undefined' ? '' : window.location.origin;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = panelAddressSchema.safeParse({ url: url.trim().replace(/\/+$/, ''), extraOrigins: extra.split(/[\s,]+/).map((o) => o.replace(/\/+$/, '')).filter(Boolean) });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? t('Check the addresses'));
    try {
      await update.mutateAsync(parsed.data);
      setError('');
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Could not save'));
    }
  }

  return (
    <SectionCard title={TITLE} className="mt-[1rem] max-w-[48rem]">
      <p className="mb-[0.9rem] text-[0.84rem] text-ink-2">
        {t('The address people open Servix at. Links in emails and messages use it. Signing in works only from an address listed here.')}
      </p>
      {url.trim().toLowerCase().startsWith('http://') && (
        <p className="mb-[0.9rem] rounded-[0.4rem] border border-amber/40 bg-amber/10 px-[0.7rem] py-[0.5rem] text-[0.8rem] text-amber">
          {t('This address is not encrypted (http): passwords and what is typed in a terminal travel in clear text. That is fine on your own network or a VPN, not over the internet. To turn HTTPS on, run on the server:')}{' '}
          <code className="text-ink">sudo servix https &lt;domain&gt;</code> {t('or, without a public domain,')} <code className="text-ink">sudo servix https &lt;name&gt; --self-signed</code>
        </p>
      )}
      <form onSubmit={onSubmit} onChange={() => setSaved(false)} className="space-y-[0.95rem]">
        <Field label={t('Address')} hint={here && here !== url ? t('You are here on {here}', { here }) : t('With http:// or https://, without a path')}>
          <TextInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t('https://panel.example.com')} autoComplete="off" spellCheck={false} />
        </Field>
        <Field label={t('Other addresses')} hint={t('One per line — a second domain, a tunnel, a VPN address')}>
          <TextArea value={extra} onChange={(e) => setExtra(e.target.value)} placeholder={t('https://servix.example.com')} spellCheck={false} className="font-mono text-[0.8rem]" />
        </Field>
        <div className="text-[0.78rem] text-ink-2">
          <p>{t("Always accepted — this server's own addresses:")}</p>
          <p className="mt-[0.2rem] break-words font-mono text-[0.74rem] text-ink">{initial.serverOrigins.join('  ·  ')}</p>
        </div>
        <p className="text-[0.78rem] text-ink-2">
          {t('Changing between http and https signs everyone out once, and passkeys belong to the address they were made on. If a wrong address ever locks you out,')} <code className="text-ink">sudo servix url &lt;address&gt;</code> {t('on the server puts it right.')}
        </p>
        <div className="flex items-center justify-end gap-[0.8rem]">
          {saved && <span role="status" className="mr-auto text-[0.8rem] text-green">{t('Saved — in force now.')}</span>}
          {error && <span role="alert" className="mr-auto text-[0.8rem] text-red">{error}</span>}
          <Button type="submit" variant="solid" disabled={update.isPending} className="h-[2.3rem] px-[1.3rem]">
            {update.isPending ? t('Saving…') : t('Save')}
          </Button>
        </div>
      </form>
    </SectionCard>
  );
}
