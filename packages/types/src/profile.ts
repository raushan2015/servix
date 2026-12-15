// Author: RAUSHAN KUMAR CHAUDHARY
import type { WorkspaceKind } from './settings.js';
/** GET /me — the signed-in user (User Profile page, top bar, profile menu). */
export interface MePreferences {
  theme?: 'dark' | 'light' | 'system';
  dateFormat?: 'MMM d, yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  notifyEmail?: boolean;
  notifySystemAlerts?: boolean;
  /** Set when my notifications also go to Telegram (PUT /me/notifications/telegram). */
  telegram?: TelegramChannel;
}

/** A person's Telegram for notifications: their own bot and the chat it writes to. */
export interface TelegramChannel {
  chatId: string;
  /** The bot's @name. */
  bot: string | null;
}

export interface MeUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  title: string | null;
  phone: string | null;
  location: string | null;
  timezone: string | null;
  language: string | null;
  bio: string | null;
  responsibilities: string | null;
  skills: string[];
  website: string | null;
  linkedin: string | null;
  github: string | null;
  twoFactorEnabled: boolean;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
  createdAt: string;
  preferences: MePreferences;
}

export interface Me {
  user: MeUser;
  /** language: Settings › General › Default Language — the panel's language for a member who has not chosen one. */
  organization: { id: string; name: string; tagline: string | null; kind: WorkspaceKind; language: string };
  role: string;
  permissions: readonly string[];
  /** The parts of My Server this person opens (docker, vms, files, storage, smb, settings). */
  areas: readonly string[];
}

/** Profile › API Access. The secret is never returned after creation. */
export interface ApiKeyItem {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  /** read: looks only. full: everything its owner may do. */
  scope: 'read' | 'full';
}

export interface CreatedApiKey extends ApiKeyItem {
  /** Full `tsk_…` secret — shown once. */
  secret: string;
}

/**
 * Opens one WebSocket (terminal, container shell, VM console) for a phone app, which has no cookie to send:
 * `?ticket=…` on the socket's address. Good once, until `expiresAt` (30 seconds).
 */
export interface SocketTicket {
  ticket: string;
  expiresAt: string;
}

/** The bell in the top bar. */
export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationFeed {
  items: NotificationItem[];
  unread: number;
  /** Email delivery is set up on this server (SMTP). */
  emailConfigured: boolean;
}

/** GET /me/techshan-account — link between this Servix panel and techshan.app for mobile discovery & updates. */
export interface TechshanAccountStatus {
  connected: boolean;
  email: string | null;
  name: string | null;
  serverId: string;
  panelUrl: string;
  linkedAt: string | null;
  lastSyncedAt: string | null;
  techshanUrl: string;
  canManage: boolean;
}

/** POST /me/techshan-account/connect — browser URL to sign in and approve linking on techshan.app. */
export interface TechshanConnectUrl {
  url: string;
}
