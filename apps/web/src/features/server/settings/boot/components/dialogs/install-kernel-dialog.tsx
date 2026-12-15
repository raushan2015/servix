// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/form/dialog';
import { Field, TextInput } from '@/components/form/fields';
import { Btn } from '@/features/server/settings/components/btn';
import { useInstallKernel } from '../../api/actions/use-install-kernel';
import { useAvailableKernels } from '../../api/queries';
import { t } from '@/lib/i18n';

/** Pick a kernel the package manager offers (or type a package name) and install it. */
export function InstallKernelDialog({ packageManager, onDone, onClose }: { packageManager: string | null; onDone: (pkg: string) => void; onClose: () => void }) {
  const available = useAvailableKernels(true);
  const install = useInstallKernel();
  const [pkg, setPkg] = useState('');
  const [error, setError] = useState<string>();
  const submit = async () => {
    setError(undefined);
    try {
      await install.mutateAsync({ package: pkg.trim() });
      onDone(pkg.trim());
      onClose();
    } catch (e) {
      if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
    }
  };
  const list = available.data ?? [];
  return (
    <Dialog
      title={t('Install Kernel')}
      subtitle={t('Installs with {v1} on the server. The new kernel is used after the next reboot.', { v1: packageManager ?? 'the package manager' })}
      width="38rem"
      onClose={onClose}
      footer={
        <>
          <Btn size="md" onClick={onClose}>
            {t('Cancel')}
          </Btn>
          <Btn variant="primary" size="md" disabled={!pkg.trim() || install.isPending} onClick={() => void submit()} icon={<Download className="h-[0.95rem] w-[0.95rem]" />}>
            {install.isPending ? t('Installing… (can take minutes)') : t('Install')}
          </Btn>
        </>
      }
    >
      <div className="scrollbar-thin mb-[0.9rem] max-h-[16rem] overflow-y-auto rounded-[0.4rem] border border-line-strong">
        {available.isLoading && <p className="p-[0.8rem] text-[0.8rem] text-ink-2">{t('Asking the package manager…')}</p>}
        {available.error && <p className="p-[0.8rem] text-[0.8rem] text-red">{available.error.message}</p>}
        {!available.isLoading && !available.error && !list.length && <p className="p-[0.8rem] text-[0.8rem] text-ink-2">{t('No kernel packages were found in the package index. Type a package name below.')}</p>}
        {list.map((k) => (
          <label key={k.package} className={`flex items-center gap-[0.7rem] border-b border-line-soft px-[0.8rem] py-[0.45rem] text-[0.8rem] last:border-0 ${k.installed ? 'text-ink-2' : 'cursor-pointer text-ink hover:bg-white/5'}`}>
            <input type="radio" name="kernel-pkg" disabled={k.installed} checked={pkg === k.package} onChange={() => setPkg(k.package)} className="accent-brand-deep" />
            <span className="min-w-0 flex-1 truncate">{k.package}</span>
            <span className="text-[0.72rem] text-ink-2">{k.installed ? t('Installed') : k.version}</span>
          </label>
        ))}
      </div>
      <Field label={t('Package')} error={error}>
        <TextInput value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder={t('linux-image-6.8.0-35-generic')} data-autofocus />
      </Field>
    </Dialog>
  );
}
