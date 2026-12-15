// Author: RAUSHAN KUMAR CHAUDHARY
import {
  Building2,
  CloudUpload,
  Database,
  FileText,
  Globe,
  Info,
  Lock,
  Mail,
  Network,
  Palette,
  Settings,
  Shield,
  ShieldCheck,
  SquareTerminal,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { t } from '@/lib/i18n';

/**
 * Every settings destination. `href` is where the card goes: a section at
 * /settings/<slug>, or the page that already owns it.
 */
export interface SettingsCard {
  slug: string;
  title: string;
  description: string;
  icon: LucideIcon;
  tile: string;
  href: string;
  keywords: string;
}

export interface SettingsGroup {
  title: string;
  cards: SettingsCard[];
}

const s = (slug: string) => `/settings/${slug}`;

export const SETTINGS: SettingsGroup[] = [
  {
    get title() { return t('Workspace & Organization'); },
    cards: [
      { slug: 'company-profile', get title() { return t('Workspace Profile'); }, get description() { return t('Name, personal or company use, and company details'); }, icon: Building2, tile: 'bg-[#1d4ed8]', href: s('company-profile'), keywords: 'company personal individual name tagline industry website phone country' },
      { slug: 'users-roles', get title() { return t('Users & Roles'); }, get description() { return t('User management, roles, permissions (RBAC)'); }, icon: Users, tile: 'bg-[#7c3aed]', href: s('users-roles'), keywords: 'members people permissions rbac invite' },
    ],
  },
  {
    get title() { return t('System Configuration'); },
    cards: [
      { slug: 'general', get title() { return t('General Settings'); }, get description() { return t('System preferences, language, timezone, date format'); }, icon: Settings, tile: 'bg-[#2563eb]', href: s('general'), keywords: 'timezone language date format currency week' },
    ],
  },
  {
    get title() { return t('Security & Access'); },
    cards: [
      { slug: 'authentication', get title() { return t('Authentication'); }, get description() { return t('Login methods, 2FA, sessions, password policy'); }, icon: Lock, tile: 'bg-[#7c3aed]', href: s('authentication'), keywords: 'login sso 2fa sessions password' },
      { slug: 'security-policies', get title() { return t('Security Policies'); }, get description() { return t('What AI Chat may do on the server without asking, access control'); }, icon: Shield, tile: 'bg-[#15803d]', href: s('security-policies'), keywords: 'ip allowlist access control ai chat assistant commands approval ask server root' },
      { slug: 'audit-logs', get title() { return t('Audit Logs'); }, get description() { return t('User activity logs, system changes, login history'); }, icon: FileText, tile: 'bg-[#475569]', href: s('audit-logs'), keywords: 'history security log sign in' },
      { slug: 'data-privacy', get title() { return t('Data Privacy'); }, get description() { return t('Privacy settings, data retention, GDPR and compliance'); }, icon: ShieldCheck, tile: 'bg-[#6d28d9]', href: s('data-privacy'), keywords: 'gdpr export retention delete' },
    ],
  },
  {
    get title() { return t('Services'); },
    cards: [
      { slug: 'servix-connect', get title() { return t('Servix Connect'); }, get description() { return t('Multi-server discovery, pairing, trust, and remote monitoring'); }, icon: Network, tile: 'bg-[#0284c7]', href: s('servix-connect'), keywords: 'connect multi server peer discovery mdns pairing trust remote' },
      { slug: 'email-notifications', get title() { return t('Email & Notifications'); }, get description() { return t('Mail server (SMTP), Telegram and what is sent'); }, icon: Mail, tile: 'bg-[#7c3aed]', href: s('email-notifications'), keywords: 'smtp email mail server telegram bot alerts test' },
    ],
  },
  {
    get title() { return t('Customization & Appearance'); },
    cards: [
      { slug: 'theme-appearance', get title() { return t('Appearance'); }, get description() { return t('Date and time format, language and how the panel shows things'); }, icon: Palette, tile: 'bg-[#ea580c]', href: '/profile?tab=preferences', keywords: 'appearance date time format language' },
      { slug: 'localization', get title() { return t('Localization'); }, get description() { return t('Languages, currencies, regional settings'); }, icon: Globe, tile: 'bg-[#1d4ed8]', href: s('general'), keywords: 'language currency region translation' },
    ],
  },
  {
    get title() { return t('System & Maintenance'); },
    cards: [
      { slug: 'automation', get title() { return t('Automation'); }, get description() { return t('Create, schedule and monitor server scripts'); }, icon: SquareTerminal, tile: 'bg-[#7c3aed]', href: s('automation'), keywords: 'automation scripts cron bash shell schedule jobs runner logs' },
      { slug: 'database-backup', get title() { return t('Database & Backup'); }, get description() { return t('Backup, restore, data export, maintenance tools'); }, icon: Database, tile: 'bg-[#1d4ed8]', href: s('database-backup'), keywords: 'backup restore export maintenance' },
      { slug: 'system-updates', get title() { return t('System Updates'); }, get description() { return t('Installed version, new versions and installing them'); }, icon: CloudUpload, tile: 'bg-[#2563eb]', href: s('system-updates'), keywords: 'version update migrations release' },
      { slug: 'about-license', get title() { return t('About & License'); }, get description() { return t('System information, open-source license, and techshan.app mobile sync'); }, icon: Info, tile: 'bg-[#475569]', href: s('about-license'), keywords: 'about license open source agpl agpl-3.0 version techshan mobile sync connect' },
    ],
  },
];

export const ALL_CARDS = SETTINGS.flatMap((g) => g.cards);

/** Old links (profile menu) that point at a card slug whose destination lives elsewhere. */
export const cardBySlug = (slug: string) => ALL_CARDS.find((c) => c.slug === slug);
