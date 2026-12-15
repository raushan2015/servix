// Author: RAUSHAN KUMAR CHAUDHARY
import { FolderOpen, FolderSymlink } from 'lucide-react';
import Link from 'next/link';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

/** Where the selected source lives on disk; opens it in My Server › Files. */
export function LogFilesCard({ path }: { path: string | null }) {
  const dir = path ? (path.endsWith('/journal') ? path : path.slice(0, path.lastIndexOf('/')) || '/') : '/var/log';
  const inFiles = (p: string) => p.startsWith('/var/log');
  const fileHref = path && !path.endsWith('/journal') && inFiles(path) ? `/server/files?path=${encodeURIComponent(dir)}&file=${encodeURIComponent(path)}` : `/server/files?path=${encodeURIComponent(inFiles(dir) ? dir : '/var/log')}`;
  return (
    <Panel icon={FolderSymlink} title={t('Log Files')} subtitle={t('Open log file location or view in file manager.')} compact>
      <div className="mx-[0.6rem] mt-[0.35rem] mb-[0.5rem] flex gap-[0.5rem]">
        <span className="flex h-[1.95rem] min-w-0 flex-1 items-center justify-between rounded-[0.35rem] border border-line-strong bg-[#071528] pr-[0.4rem] pl-[0.6rem] text-[0.76rem] text-white">
          <span className="truncate" title={path ?? ''}>
            {path ?? t('Kernel ring buffer / service journal')}
          </span>
          <Link href={`/server/files?path=${encodeURIComponent(inFiles(dir) ? dir : '/var/log')}`} aria-label={t('Open folder in Files')} className="text-ink hover:text-white">
            <FolderOpen className="h-[1rem] w-[1rem]" />
          </Link>
        </span>
        <Link href={fileHref} className="flex h-[1.95rem] items-center gap-[0.45rem] rounded-[0.35rem] border border-line-strong bg-[#071d39] px-[0.8rem] text-[0.78rem] text-white hover:border-brand/60">
          <FolderOpen className="h-[1rem] w-[1rem]" /> {t('Open')}
        </Link>
      </div>
    </Panel>
  );
}
