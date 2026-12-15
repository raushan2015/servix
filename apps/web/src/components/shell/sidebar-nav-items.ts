// Author: RAUSHAN KUMAR CHAUDHARY
import { Activity, Blocks, Bot, CalendarClock, Container, Cpu, FolderOpen, FolderSymlink, Gauge, GitFork, HardDrive, Layers, Library, ListChecks, MessagesSquare, MonitorCog, Network, Settings, ShieldAlert, SlidersHorizontal, TestTube2, Wrench, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n';

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** The part of My Server the page belongs to; a person who was not given it does not see the entry. */
  area?: string;
}

/** Managing the server — the main menu; shown to the organization that owns this server. */
export const SERVER_NAV: NavItem[] = [
  { get label() { return t('Dashboard'); }, href: '/server', icon: Gauge },
  { get label() { return t('Docker'); }, href: '/server/docker', area: 'docker', icon: Container },
  { get label() { return t('Virtual Machines'); }, href: '/server/vms', area: 'vms', icon: MonitorCog },
  { get label() { return t('Files'); }, href: '/server/files', area: 'files', icon: FolderOpen },
  { get label() { return t('SMB Shares'); }, href: '/server/smb', area: 'smb', icon: FolderSymlink },
  { get label() { return t('Storage'); }, href: '/server/storage', area: 'storage', icon: HardDrive },
  { get label() { return t('Systems'); }, href: '/systems', icon: Blocks },
  { get label() { return t('Tools'); }, href: '/server/settings/tools', area: 'settings', icon: Wrench },
  { get label() { return t('Settings'); }, href: '/server/settings', area: 'settings', icon: Settings },
];

/** AI on the server: the assistant that manages it on request, the AI agents installed on it, and the skills they share. Owner only. */
export const AI_NAV: NavItem[] = [
  { get label() { return t('AI Chat'); }, href: '/chat', icon: MessagesSquare },
  { get label() { return t('AI Agents'); }, href: '/ai-agents', icon: Bot },
  { get label() { return t('Skills'); }, href: '/skills', icon: Library },
];

/** Servix Compute: distributed resource pool, policies, production protection, reservations & diagnostics. */
export const COMPUTE_NAV: NavItem[] = [
  { get label() { return t('Overview'); }, href: '/compute', icon: Cpu },
  { get label() { return t('Nodes'); }, href: '/compute/nodes', icon: Network },
  { get label() { return t('Workloads'); }, href: '/compute/workloads', icon: ListChecks },
  { get label() { return t('Cooperation'); }, href: '/compute/cooperation', icon: GitFork },
  { get label() { return t('Scheduler'); }, href: '/compute/scheduler', icon: CalendarClock },
  { get label() { return t('Resource Policies'); }, href: '/compute/policies', icon: SlidersHorizontal },
  { get label() { return t('Protection'); }, href: '/compute/protection', icon: ShieldAlert },
  { get label() { return t('Allocations'); }, href: '/compute/allocations', icon: Layers },
  { get label() { return t('Diagnostics'); }, href: '/compute/diagnostics', icon: TestTube2 },
  { get label() { return t('Activity'); }, href: '/compute/activity', icon: Activity },
];
