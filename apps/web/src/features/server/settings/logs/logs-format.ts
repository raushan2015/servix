// Author: RAUSHAN KUMAR CHAUDHARY
import type { LogCategory, LogLevel } from '@servix/types';
import { Box, Container, Cpu, FileText, Settings2, ShieldCheck, SquarePlus, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n';

export const CATEGORIES: { id: LogCategory; label: string; icon: LucideIcon; /** Source that means "everything in this tab". */ all?: string }[] = [
  { id: 'system', get label() { return t('System Logs'); }, icon: FileText, all: 'journal' },
  { id: 'service', get label() { return t('Service Logs'); }, icon: Settings2, all: 'journal' },
  { id: 'application', get label() { return t('Application Logs'); }, icon: Box },
  { id: 'security', get label() { return t('Security Logs'); }, icon: ShieldCheck, all: 'security' },
  { id: 'docker', get label() { return t('Docker Logs'); }, icon: Container },
  { id: 'kernel', get label() { return t('Kernel Logs'); }, icon: Cpu, all: 'kernel' },
  { id: 'custom', get label() { return t('Custom Logs'); }, icon: SquarePlus },
];

/** Word and colours per level, as in the Log Viewer. */
export const LEVEL: Record<LogLevel, { word: string; text: string; badge: string }> = {
  debug: { word: 'DEBUG', text: 'text-ink-2', badge: 'border-line-strong bg-white/5 text-ink-2' },
  info: { word: 'INFO', text: 'text-green', badge: 'border-green/40 bg-green/10 text-green' },
  warning: { word: 'WARN', text: 'text-amber', badge: 'border-amber/50 bg-amber/15 text-amber' },
  error: { word: 'ERROR', text: 'text-[#ff4d5e]', get badge() { return t('border-red/60 bg-[#6b1426] text-[#ff8a9a]'); } },
  critical: { word: 'CRIT', text: 'text-[#ff4d5e]', get badge() { return t('border-red/60 bg-[#6b1426] text-[#ff8a9a]'); } },
};

export type RangeId = '15m' | '1h' | '6h' | '24h' | '7d' | 'all' | 'custom';
export const RANGES: [RangeId, string, number | null][] = [
  ['15m', 'Last 15 minutes', 15 * 60_000],
  ['1h', 'Last hour', 3_600_000],
  ['6h', 'Last 6 hours', 6 * 3_600_000],
  ['24h', 'Last 24 hours', 86_400_000],
  ['7d', 'Last 7 days', 7 * 86_400_000],
  ['all', 'All time', null],
  ['custom', 'Custom range', null],
];

/** "Sep 22 10:24:31" */
export const logStamp = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).replace(',', '') : '');

/** Value for <input type="datetime-local"> in the browser's zone. */
export const toLocalInput = (ms: number) => {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
};
