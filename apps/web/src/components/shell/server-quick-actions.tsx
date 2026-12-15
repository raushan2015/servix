// Author: RAUSHAN KUMAR CHAUDHARY
import { CircleFadingPlus, FileInput, FolderOpenDot, ScrollText, CircleGauge, Search, SquareArrowDownRight, SquarePlus, FileCode2, FilePlus, FolderPlus, HardDrive, Network, Plus, RefreshCw, SquareTerminal, Upload, Download, Layers, Monitor, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { t } from '@/lib/i18n';

export type ServerActionSet = 'dashboard' | 'docker' | 'vms' | 'files' | 'storage' | 'smb';

/** My Server sidebar shortcuts; each page opens them from ?action=. */
const SETS: Record<ServerActionSet, { label: string; icon: LucideIcon; href: string }[]> = {
  dashboard: [
    { get label() { return t('Open Terminal'); }, icon: SquareTerminal, href: '/server?action=terminal' },
    { get label() { return t('System Details'); }, icon: CircleGauge, href: '/server?action=details' },
    { get label() { return t('Refresh Metrics'); }, icon: RefreshCw, href: '/server?action=refresh' },
  ],
  docker: [
    { get label() { return t('Deploy Stack'); }, icon: Plus, href: '/server/docker?action=compose' },
    { get label() { return t('Pull Image'); }, icon: Download, href: '/server/docker?action=pull' },
    { get label() { return t('Create Container'); }, icon: Layers, href: '/server/docker?action=create' },
    { get label() { return t('Import Compose'); }, icon: FileCode2, href: '/server/docker?action=compose' },
  ],
  vms: [
    { get label() { return t('Create VM'); }, icon: Plus, href: '/server/vms?action=create' },
    { get label() { return t('Import VM'); }, icon: Monitor, href: '/server/vms?action=import' },
    { get label() { return t('Network Settings'); }, icon: Network, href: '/server/vms?tab=networks' },
    { get label() { return t('Storage Management'); }, icon: HardDrive, href: '/server/vms?tab=pools' },
  ],
  smb: [
    { get label() { return t('Add Share'); }, icon: Plus, href: '/server/smb?action=create' },
    { get label() { return t('Import Config'); }, icon: FileInput, href: '/server/smb?action=import' },
    { get label() { return t('Open in File Manager'); }, icon: FolderOpenDot, href: '/server/smb?action=files' },
    { get label() { return t('View SMB Logs'); }, icon: ScrollText, href: '/server/smb?action=logs' },
  ],
  storage: [
    { get label() { return t('Scan for Drives'); }, icon: Search, href: '/server/storage?action=scan' },
    { get label() { return t('Mount Drive'); }, icon: SquareArrowDownRight, href: '/server/storage?action=mount' },
    { get label() { return t('Create Partition'); }, icon: SquarePlus, href: '/server/storage?action=partition' },
    { get label() { return t('Format Drive'); }, icon: CircleFadingPlus, href: '/server/storage?action=format' },
  ],
  files: [
    { get label() { return t('Upload Files'); }, icon: Upload, href: '/server/files?action=upload' },
    { get label() { return t('Create Folder'); }, icon: FolderPlus, href: '/server/files?action=folder' },
    { get label() { return t('New File'); }, icon: FilePlus, href: '/server/files?action=file' },
    { get label() { return t('Open Terminal'); }, icon: SquareTerminal, href: '/server/files?action=terminal' },
  ],
};

export function ServerQuickActions({ set = 'dashboard' }: { set?: ServerActionSet }) {
  return (
    <section className="ml-[0.5rem] shrink-0 rounded-[0.6rem] border border-[#102139] bg-[#041020] px-[0.55rem] pt-[0.6rem] pb-[0.5rem]">
      <h2 className="mb-[0.45rem] pl-[0.5rem] text-[0.88rem] font-semibold text-ink">{t('Quick Actions')}</h2>
      <div className="space-y-[0.32rem]">
        {SETS[set].map(({ label, icon: Icon, href }) => (
          <Link key={label} href={href} className="flex h-[1.95rem] items-center gap-[0.75rem] rounded-[0.35rem] border border-[#122c50] bg-[#071d39] pl-[0.9rem] text-[0.82rem] whitespace-nowrap text-ink hover:border-brand/60">
            <Icon className="h-[1rem] w-[1rem]" strokeWidth={1.8} />
            {label}
          </Link>
        ))}
      </div>
    </section>
  );
}
