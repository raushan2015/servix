// Author: RAUSHAN KUMAR CHAUDHARY
import { Box } from 'lucide-react';
import Link from 'next/link';
import { t, tk } from '@/lib/i18n';

const STEPS: [string, string][] = [
  [tk('Servix Panel'), tk('Server Tools → Containers → Install Docker & Docker Compose')],
  [tk('Ubuntu / Debian / Fedora'), tk('curl -fsSL https://get.docker.com | sudo sh && sudo systemctl enable --now docker')],
];

/** Shown instead of the container list when Docker is not installed or not running on the host. */
export function DockerMissing({ reason }: { reason?: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[0.8rem] border-t border-line px-[2rem] text-center">
      <Box className="h-[2.2rem] w-[2.2rem] text-brand-2" />
      <div>
        <p className="text-[1rem] font-semibold text-white">
          {t('Docker is not installed or not running on this server')}
        </p>
        <p className="mt-[0.2rem] text-[0.8rem] text-ink-2">
          {(reason ?? t('The Docker daemon (/var/run/docker.sock) could not be reached.')).replace(/\.?$/, '.')}
        </p>
      </div>
      <ul className="w-full max-w-[40rem] space-y-[0.35rem] text-left">
        {STEPS.map(([where, cmd]) => (
          <li
            key={where}
            className="rounded-[0.4rem] border border-line bg-panel-2/60 px-[0.7rem] py-[0.4rem]"
          >
            <span className="block text-[0.7rem] text-ink-2">{t(where)}</span>
            <code className="font-mono text-[0.72rem] text-ink">{t(cmd)}</code>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-[0.8rem] text-[0.76rem]">
        <Link
          href="/server/settings/tools"
          className="rounded-[0.35rem] bg-brand-deep px-[0.85rem] py-[0.35rem] font-medium text-white hover:bg-brand"
        >
          {t('Install from Server Tools')}
        </Link>
        <span className="text-ink-2">{t('This page picks it up automatically once Docker is running.')}</span>
      </div>
    </div>
  );
}
