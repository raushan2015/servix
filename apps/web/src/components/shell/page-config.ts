// Author: RAUSHAN KUMAR CHAUDHARY
import { t, tk } from '@/lib/i18n';

/**
 * Per-page shell settings: which top-nav item is
 * active, the search placeholder, and the sidebar slot below the nav.
 */
export type SidebarSlot =
  | { kind: 'promo'; lines: string[]; sub?: string[] }
  | { kind: 'profile' }
  | { kind: 'server'; promo: string[]; actions?: 'dashboard' | 'docker' | 'vms' | 'files' | 'storage' | 'smb' };

export interface PageShellConfig {
  topNav?: 'office' | 'chat' | 'settings';
  search: string;
  sidebar: SidebarSlot;
  footer: boolean;
  /** Page has a full-width bottom row that also runs under the sidebar. */
  bottomBand: boolean;
  /** Content runs edge to edge. */
  bleed: boolean;
  /** Footer status line. */
  footerStatus?: string;
}

const DEFAULT: PageShellConfig = {
  get search() { return t('Search anything...'); },
  sidebar: { kind: 'promo', lines: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] },
  footer: true,
  bottomBand: false,
  bleed: false,
};

const PAGES: Record<string, Partial<PageShellConfig>> = {
  '/chat': {
    topNav: 'chat',
    footer: false,
    get search() { return t('Search conversations...'); },
    sidebar: { kind: 'promo', lines: [tk('Ask.'), tk('It Is Done.')] },
  },
  '/ai-agents': {
    get search() { return t('Search AI agents...'); },
    sidebar: { kind: 'promo', lines: [tk('Install'), tk('Update'), tk('Sign In.')] },
  },
  '/skills': {
    get search() { return t('Search skills...'); },
    sidebar: { kind: 'promo', lines: [tk('Learn'), tk('Share'), tk('Improve'), tk('Together.')] },
  },
  '/systems': {
    bottomBand: true,
    get search() { return t('Search systems, services, logs...'); },
    sidebar: { kind: 'promo', lines: [tk('Stable'), tk('Secure'), tk('Scalable'), tk('Together.')] },
  },
  '/settings': {
    footer: false,
    topNav: 'settings',
    get search() { return t('Search settings, users, modules...'); },
    sidebar: { kind: 'promo', lines: [tk('Configure'), tk('Customize'), tk('Control'), tk('Your System.')] },
  },
  '/settings/automation$': {
    footer: false,
    topNav: 'settings',
    get search() { return t('Search automations, scripts, runs...'); },
    sidebar: { kind: 'promo', lines: [tk('Automate'), tk('Schedule'), tk('Monitor'), tk('Your Server.')] },
  },
  '/profile': { sidebar: { kind: 'profile' }, footer: false },
  '/server': {
    topNav: 'office',
    get search() { return t('Search server, containers, files...'); },
    sidebar: { kind: 'promo', lines: [tk('Your'), tk('Server,'), tk('Your'), tk('Control.')] },
  },
  // Dashboard only (exact path); sub-pages keep the promo above.
  '/server$': {
    topNav: 'office',
    sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] },
  },
  '/server/docker$': { sidebar: { kind: 'server', actions: 'docker', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/vms$': { sidebar: { kind: 'server', actions: 'vms', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/smb$': {
    topNav: 'office',
    get search() { return t('Search shares, files, users, or settings...'); },
    get footerStatus() { return t('All Systems Operational'); },
    sidebar: { kind: 'server', actions: 'smb', promo: [tk('Secure'), tk('Share'), tk('Collaborate.')] },
  },
  '/server/storage$': {
    topNav: 'office',
    get search() { return t('Search drives, partitions, filesystems...'); },
    get footerStatus() { return t('All Systems Operational'); },
    sidebar: { kind: 'server', actions: 'storage', promo: [tk('Manage.'), tk('Store.'), tk('Secure.'), tk('Always Available.')] },
  },
  // My Server › Settings (sub-pages share the dashboard's Quick Actions).
  '/server/settings': {
    get footerStatus() { return t('All Systems Operational'); },
    get search() { return t('Search settings, users, services...'); },
    sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] },
  },
  '/server/settings/system$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, users, services...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/network$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, network, users...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/remote-access$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, services, users...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/users-groups$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, users, services...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/security$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, security, users...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/services$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, services, users...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/boot-kernel$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, boot, kernel, grub...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/processes$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, processes, services...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/logs$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, logs, system, services...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/settings/scheduled-jobs$': { get footerStatus() { return t('All Systems Operational'); }, get search() { return t('Search settings, jobs, tasks, services...'); }, sidebar: { kind: 'server', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/server/files$': { topNav: 'office', get search() { return t('Search files, folders, or content...'); }, sidebar: { kind: 'server', actions: 'files', promo: [tk('A Smarter'), tk('Tomorrow,'), tk('Together.')] } },
  '/compute': {
    topNav: 'office',
    footer: false,
    get search() { return t('Search compute nodes, policies, diagnostics...'); },
    sidebar: { kind: 'promo', lines: [tk('Share'), tk('Capacity,'), tk('Protect'), tk('Production.')] },
  },
};

export function pageShellConfig(pathname: string): PageShellConfig {
  if (PAGES[`${pathname}$`]) return { ...DEFAULT, ...PAGES[`${pathname}$`] };
  const key = Object.keys(PAGES)
    .filter((p) => !p.endsWith('$'))
    .sort((a, b) => b.length - a.length)
    .find((p) => pathname === p || pathname.startsWith(`${p}/`));
  return { ...DEFAULT, ...(key ? PAGES[key] : {}) };
}
