// Author: RAUSHAN KUMAR CHAUDHARY
/** Settings hub + sections (docs/design/mockups/Settings-page.PNG). */
export interface SettingsOverview {
  status: { key: 'database' | 'api' | 'jobs'; label: string; state: 'online' | 'degraded' | 'offline' | 'not_configured'; detail: string | null }[];
  info: { version: string; environment: string; tenant: string; database: string; serverTime: string; timezone: string; uptimeSeconds: number };
}

/** How a workspace is used: by one person on their own, or by a company. */
export type WorkspaceKind = 'personal' | 'company';

/** The workspace's profile; the company fields only matter for kind "company". */
export interface CompanyProfile {
  kind: WorkspaceKind;
  name: string;
  slug: string;
  tagline: string | null;
  industry: string | null;
  size: string | null;
  country: string | null;
  website: string | null;
  phone: string | null;
  timezone: string;
  createdAt: string;
}

export interface GeneralSettings {
  timezone: string;
  language: string;
  dateFormat: 'MMM d, yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  weekStartsOn: 'monday' | 'sunday';
  currency: string;
}

export interface MemberRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  image: string | null;
  role: string;
  /** The parts of My Server this person opens (all of them for an administrator). */
  areas: string[];
  title: string | null;
  lastLoginAt: string | null;
  joinedAt: string;
}

/** A person just added, or whose password was just set again: the password to hand them, shown this once. */
export interface MemberWithPassword extends MemberRow {
  password: string;
}

export interface AuditLogRow {
  id: string;
  action: string;
  actor: string | null;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface SettingsActivityRow {
  id: string;
  title: string;
  detail: string | null;
  kind: 'settings' | 'user' | 'module' | 'backup' | 'key' | 'security';
  createdAt: string;
}

/** Settings › Email & Notifications: the mail server of the whole install. */
export interface ServerEmailSettings {
  host: string;
  port: number;
  /** STARTTLS (usually port 587), TLS from the first byte (465), or none. */
  security: 'starttls' | 'tls' | 'none';
  username: string;
  /** "••••abcd" when a password is stored; never the password. */
  passwordHint: string | null;
  fromName: string;
  fromAddress: string;
  /** Whether a mail server is saved in Settings › Email & Notifications, or unset (emails go to the log). */
  source: 'panel' | 'none';
}

/** Settings › General: the address people open the panel at. */
/** Settings › Database: the whole copies of the panel's database kept on the server. */
export interface DatabaseCopies {
  /** false: this Servix was not installed with the installer (a development stack), so nothing copies its database from here. */
  available: boolean;
  /** The folder on the server the copies are kept in; only root reads it. */
  folder: string;
  /** Newest first. */
  copies: { name: string; sizeBytes: number; madeAt: string }[];
  /** A copy is being made right now. */
  running: boolean;
  /** Why the last copy asked for was not made; null when it was. */
  failed: string | null;
}

export interface PanelAddressSettings {
  /** Used in links in emails and messages. */
  url: string;
  /** More addresses sign-in is accepted from (a second domain, a tunnel). */
  extraOrigins: string[];
  /** This server's own addresses, always accepted. */
  serverOrigins: string[];
  /** false: the address comes from the install's settings file. */
  setHere: boolean;
}

