// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { StoragePool, VmTemplate } from '@servix/types';
import { Button } from '@servix/ui';
import { useState, type FormEvent } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, SelectInput, TextInput } from '@/components/form/fields';
import { useDownloadIso } from '../../api/actions/use-download-iso';
import { StorageLocationField } from '../storage-location-field';
import { t as tr } from '@/lib/i18n';

/** Download an ISO (a template's current release, or any https link) into a storage location. */
export function DownloadIsoDialog({
  templates,
  pools,
  initialTemplate,
  onClose,
}: {
  templates: VmTemplate[];
  pools: StoragePool[];
  initialTemplate?: string;
  onClose: () => void;
}) {
  const download = useDownloadIso();
  const public_ = templates.filter((t) => t.isoUrl);
  const [src, setSrc] = useState(initialTemplate ?? public_[0]?.key ?? 'url');
  const [url, setUrl] = useState('');
  const [pool, setPool] = useState(pools.find((p) => p.state === 'active')?.name ?? '');
  const [error, setError] = useState<string>();

  async function go(e: FormEvent) {
    e.preventDefault();
    setError(undefined);
    try {
      await download.mutateAsync(
        src === 'url' ? { url: url.trim(), pool } : { template: src, pool },
      );
      onClose();
    } catch (err) {
      if (err instanceof Error && err.message !== 'Cancelled') setError(err.message);
    }
  }

  return (
    <Dialog
      title={tr('Download ISO')}
      subtitle={tr('Runs on the server in the background; progress shows at the bottom right.')}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose} className="h-[2.3rem] px-[1rem]">
            {tr('Cancel')}
          </Button>
          <Button
            type="submit"
            form="download-iso"
            variant="solid"
            disabled={download.isPending || !pool}
            className="h-[2.3rem] px-[1.2rem]"
          >
            {download.isPending ? tr('Starting…') : tr('Download')}
          </Button>
        </>
      }
    >
      <form id="download-iso" onSubmit={go} className="space-y-[0.8rem]">
        <Field label={tr('ISO')}>
          <SelectInput value={src} onChange={(e) => setSrc(e.target.value)}>
            {public_.map((t) => (
              <option key={t.key} value={t.key}>
                {tr('{name} (latest release)', { name: t.name })}
              </option>
            ))}
            <option value="url">{tr('Other — paste a link')}</option>
          </SelectInput>
        </Field>
        {src === 'url' && (
          <Field label={tr('Link')} hint={tr('https:// link ending in .iso')}>
            <TextInput
              data-autofocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={tr('https://example.org/distro.iso')}
            />
          </Field>
        )}
        <StorageLocationField pools={pools} value={pool} onChange={setPool} />
        {error && <p className="text-[0.8rem] text-red">{error}</p>}
      </form>
    </Dialog>
  );
}
