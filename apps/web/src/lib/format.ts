// Author: RAUSHAN KUMAR CHAUDHARY
import { t } from '@/lib/i18n';

const ROLE_LABELS: Record<string, string> = {
  get owner() { return t('Main Administrator'); },
  get admin() { return t('Administrator'); },
  get operator() { return t('Operator'); },
  get viewer() { return t('Viewer'); },
};

export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role;

export const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

/** "2m ago", "1h ago", "3d ago" */
export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good Morning';
  if (h < 18) return 'Good Afternoon';
  return 'Good Evening';
}

/** "Created a task" → "created a task" after a name; acronyms stay ("API key updated" → "API key updated"). */
export const lowerFirst = (s: string) => (/^[A-Z][A-Z0-9]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
