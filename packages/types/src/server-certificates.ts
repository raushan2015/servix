// Author: RAUSHAN KUMAR CHAUDHARY
export interface CertificateInfo {
  id: string;
  name: string; // e.g. unraid.local
  issuer: string; // e.g. Let's Encrypt
  type: string; // e.g. RSA 2048
  validFrom: string; // "Sep 01, 2026"
  validTo: string; // "Dec 01, 2026"
  status: 'Valid' | 'Expiring' | 'Expired';
  daysRemaining: number;
  autoRenew: boolean;
  service: string; // e.g. Nginx (Web UI)
  serialNumber: string;
  subject: string;
  san: string[];
  /** Where the certificate was found (added by the real scanner). */
  path?: string;
  source?: 'letsencrypt' | 'tailscale' | 'system' | 'import';
  /** The PEM chain as read from disk (leaf first), when available. */
  pem?: string;
  /** Parsed trust chain (leaf first) — type + validity per link. */
  chain?: { title: string; type: string; valid: string }[];
}

export interface AcmeSettings {
  /** The renewal schedule is on (certbot installed and its timer or cron entry active). */
  enabled: boolean;
  /** certbot is on this server. */
  installed?: boolean;
  /** What runs the renewals: "certbot.timer", "cron (/etc/cron.d/…)", or null when nothing does. */
  schedule?: string | null;
  email: string;
  challengeType: string;
  domains: string[];
}

export interface CertificatesOverview {
  summary: {
    total: number;
    validCount: number;
    expiringCount: number;
    expiredCount: number;
    domainsCovered: number;
    domainsList: string;
  };
  certificates: CertificateInfo[];
  acme: AcmeSettings;
}

/** One CA the host trusts (its system trust store). */
export interface CertificateAuthority {
  id: string;
  name: string;
  organization: string;
  validTo: string;
  status: 'Valid' | 'Expiring' | 'Expired';
  daysRemaining: number;
  /** Added on this server (removable); the rest ship with the distribution. */
  local: boolean;
}

export interface CertificateAuthoritiesOverview {
  /** The bundle the list was read from, or null when the host has none. */
  store: string | null;
  /** Where added CAs go, or null when this distribution's trust tool was not found. */
  anchors: string | null;
  authorities: CertificateAuthority[];
}

/** A certificate signing request made on this server; its private key stays on the host. */
export interface CertificateRequest {
  id: string;
  commonName: string;
  san: string[];
  organization: string;
  key: 'rsa-2048' | 'rsa-4096' | 'ec-p256';
  createdAt: string;
  csrPath: string;
  keyPath: string;
}
