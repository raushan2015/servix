// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { SmbService } from '@servix/types';
import { PackagePlus } from 'lucide-react';
import { useState } from 'react';
import { useInstallSamba } from '../api/actions/use-install-samba';
import { t } from '@/lib/i18n';

/** Samba is not on the server: explain, and install it with the host's package manager. */
export function SambaMissing({ service }: { service: SmbService }) {
  const install = useInstallSamba();
  const [error, setError] = useState<string>();
  return (
    <section className="flex flex-1 flex-col items-center justify-center rounded-card border border-line bg-panel p-[2rem] text-center">
      <PackagePlus className="h-[3rem] w-[3rem] text-brand-2" />
      <h2 className="mt-[0.8rem] text-[1.3rem] font-semibold text-white">{t('Samba is not installed on this server')}</h2>
      <p className="mt-[0.4rem] max-w-[36rem] text-[0.88rem] text-ink">
        {t('SMB shares are served by Samba.')} {service.packageManager ? t('Servix can install it with {packageManager} and start it — nothing is shared until you create a share.', { packageManager: service.packageManager }) : t('No supported package manager was found; install Samba with your system tools, then reload this page.')}
      </p>
      {service.packageManager && (
        <button
          type="button"
          disabled={install.isPending}
          onClick={async () => {
            setError(undefined);
            try {
              await install.mutateAsync();
            } catch (e) {
              if (e instanceof Error && e.message !== 'Cancelled') setError(e.message);
            }
          }}
          className="mt-[1.2rem] h-[2.6rem] rounded-[0.45rem] bg-brand-deep px-[1.3rem] text-[0.9rem] font-medium text-white hover:bg-brand disabled:opacity-60"
        >
          {install.isPending ? t('Installing Samba… (a minute or two)') : t('Install Samba')}
        </button>
      )}
      {error && <p className="mt-[0.8rem] max-w-[36rem] text-[0.82rem] text-red">{error}</p>}
      <p className="mt-[1rem] text-[0.76rem] text-muted">{t('Samba listens on TCP 445. Keep it behind your firewall/router unless you mean to share over the internet.')}</p>
    </section>
  );
}
