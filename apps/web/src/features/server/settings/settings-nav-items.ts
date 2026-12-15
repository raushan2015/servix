// Author: RAUSHAN KUMAR CHAUDHARY
import {
  ArchiveRestore,
  Bell,
  CalendarClock,
  Clock,
  Cpu,
  FileCog,
  FileText,
  Globe,
  Layers,
  Lock,
  Network,
  Package,
  PackageCheck,
  Power,
  ScreenShare,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  SquareTerminal,
  Users,
  Workflow,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { t } from '@/lib/i18n';

export interface SettingsNavItem {
  label: string;
  /** Route under /server/settings; null = not built yet. */
  slug: string | null;
  /** Optional explicit destination outside /server/settings (e.g. full-width workspace). */
  href?: string;
  icon: LucideIcon;
  /** Second line on the active item. */
  hint: string;
}

/** My Server › Settings sections, arranged alphabetically. */
export const SETTINGS_NAV: SettingsNavItem[] = [
  { get label() { return t('Advanced'); }, slug: 'advanced', icon: SlidersHorizontal, get hint() { return t('Advanced configuration'); } },
  { get label() { return t('Automation'); }, slug: 'automation', href: '/settings/automation', icon: Workflow, get hint() { return t('Scripts, schedules and live runs'); } },
  { get label() { return t('Backup & Recovery'); }, slug: 'backup-recovery', icon: ArchiveRestore, get hint() { return t('Backups and restore'); } },
  { get label() { return t('Boot & Kernel'); }, slug: 'boot-kernel', icon: Power, get hint() { return t('GRUB, kernel, startup settings'); } },
  { get label() { return t('Certificates'); }, slug: 'certificates', icon: Lock, get hint() { return t('TLS certificates'); } },
  { get label() { return t('Configuration Files'); }, slug: 'configuration-files', icon: FileCog, get hint() { return t('Edit system files'); } },
  { get label() { return t('Diagnostics'); }, slug: 'diagnostics', icon: Stethoscope, get hint() { return t('Health checks'); } },
  { get label() { return t('DNS & Host Resolution'); }, slug: 'dns', icon: Globe, get hint() { return t('Resolvers and hosts file'); } },
  { get label() { return t('Logs'); }, slug: 'logs', icon: FileText, get hint() { return t('System, service and app logs'); } },
  { get label() { return t('Monitoring & Alerts'); }, slug: 'monitoring', icon: Bell, get hint() { return t('Alerts and thresholds'); } },
  { get label() { return t('Network'); }, slug: 'network', icon: Network, get hint() { return t('Network interfaces and IP'); } },
  { get label() { return t('Packages & Updates'); }, slug: 'packages-updates', icon: Package, get hint() { return t('APT, repositories, system updates'); } },
  { get label() { return t('Processes'); }, slug: 'processes', icon: Cpu, get hint() { return t('View and manage running processes'); } },
  { get label() { return t('Remote Access'); }, slug: 'remote-access', icon: ScreenShare, get hint() { return t('SSH, SFTP and access control'); } },
  { get label() { return t('Scheduled Jobs'); }, slug: 'scheduled-jobs', icon: CalendarClock, get hint() { return t('(cron, automated tasks)'); } },
  { get label() { return t('Security'); }, slug: 'security', icon: ShieldCheck, get hint() { return t('Firewall, Fail2ban, AppArmor'); } },
  { get label() { return t('Server Tools'); }, slug: 'tools', icon: PackageCheck, get hint() { return t('Tools this panel works with'); } },
  { get label() { return t('Services'); }, slug: 'services', icon: Layers, get hint() { return t('systemd service management'); } },
  { get label() { return t('System'); }, slug: 'system', icon: Settings, get hint() { return t('Basic system configuration'); } },
  { get label() { return t('Terminal'); }, slug: 'terminal', icon: SquareTerminal, get hint() { return t('Root shell'); } },
  { get label() { return t('Time Synchronization'); }, slug: 'time', icon: Clock, get hint() { return t('NTP and time zone'); } },
  { get label() { return t('UPS'); }, slug: 'ups', icon: Zap, get hint() { return t('UPS devices and automatic shutdown'); } },
  { get label() { return t('Users & Groups'); }, slug: 'users-groups', icon: Users, get hint() { return t('Manage users and permissions'); } },
];

export const settingsHref = (slug: string) => `/server/settings/${slug}`;

export const settingsItemHref = (item: Pick<SettingsNavItem, 'slug' | 'href'>) =>
  item.href ?? (item.slug ? settingsHref(item.slug) : '');
