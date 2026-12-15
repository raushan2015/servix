// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobCategory, ScheduledJob } from '@servix/types';
import { Box, CloudUpload, Code2, Container, Database, HeartPulse, PackageCheck, Send, Settings, Sparkles, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n';

export const CATEGORY: Record<JobCategory, { label: string; icon: LucideIcon; color: string }> = {
  backup: { get label() { return t('Backup'); }, icon: Box, color: 'text-[#4aa8ff]' },
  maintenance: { get label() { return t('Maintenance'); }, icon: Sparkles, color: 'text-amber' },
  updates: { get label() { return t('Updates'); }, icon: PackageCheck, color: 'text-[#60a5fa]' },
  monitoring: { get label() { return t('Monitoring'); }, icon: HeartPulse, color: 'text-[#facc15]' },
  docker: { get label() { return t('Docker'); }, icon: Container, color: 'text-[#2496ed]' },
  database: { get label() { return t('Database'); }, icon: Database, color: 'text-[#f59e0b]' },
  sync: { get label() { return t('Sync'); }, icon: CloudUpload, color: 'text-[#38bdf8]' },
  reports: { get label() { return t('Reports'); }, icon: Send, color: 'text-[#818cf8]' },
  custom: { get label() { return t('Custom'); }, icon: Code2, color: 'text-[#f43f5e]' },
  system: { get label() { return t('System'); }, icon: Settings, color: 'text-ink-2' },
};

/** Categories a new job can have (System is for jobs found in the system's crontabs). */
export const EDITABLE_CATEGORIES = (Object.keys(CATEGORY) as JobCategory[]).filter((c) => c !== 'system');

/** This page's export format (Import reads it back). */
export function exportJobs(jobs: ScheduledJob[]): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), jobs: jobs.filter((j) => j.managed).map(({ name, description, command, schedule, category, enabled }) => ({ name, description, command, schedule, category, enabled })) }, null, 2);
}
