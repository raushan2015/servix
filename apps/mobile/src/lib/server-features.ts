// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Maps features to the first server version that has them (MOBILE-SYSTEM-DESIGN §12).
 * A "dev" version counts as the newest.
 */

export const OLDEST_SUPPORTED_RELEASE = 'v1.0.316';

export type ServerFeature =
  | 'panel'
  | 'socketTickets'
  | 'dashboard'
  | 'dockerContainers'
  | 'dockerUpdates'
  | 'services'
  | 'aiChat'
  | 'notifications'
  | 'systems'
  | 'profile';

export const SERVER_FEATURE_MIN_VERSION: Record<ServerFeature, string> = {
  panel: '1.0.316',
  socketTickets: '1.0.316',
  dashboard: '1.0.316',
  dockerContainers: '1.0.316',
  dockerUpdates: '1.0.316',
  services: '1.0.316',
  aiChat: '1.0.316',
  notifications: '1.0.316',
  systems: '1.0.316',
  profile: '1.0.316',
};

export function parseSemver(version: string): [number, number, number] | 'dev' | null {
  const cleaned = version.trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned === 'dev' || cleaned.startsWith('dev-')) return 'dev';
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(cleaned);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function isVersionAtLeast(serverVersion: string | null | undefined, requiredVersion: string): boolean {
  if (!serverVersion) return true;
  const current = parseSemver(serverVersion);
  if (current === 'dev') return true;
  const required = parseSemver(requiredVersion);
  if (!current || !required || required === 'dev') return true;

  for (let i = 0; i < 3; i++) {
    const a = current[i] ?? 0;
    const b = required[i] ?? 0;
    if (a > b) return true;
    if (a < b) return false;
  }
  return true;
}

export function supportsFeature(serverVersion: string | null | undefined, feature: ServerFeature): boolean {
  const minVersion = SERVER_FEATURE_MIN_VERSION[feature];
  return isVersionAtLeast(serverVersion, minVersion);
}

export function requiredVersionFor(feature: ServerFeature): string {
  return `v${SERVER_FEATURE_MIN_VERSION[feature]}`;
}
