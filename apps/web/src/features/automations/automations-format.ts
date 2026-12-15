// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  AutomationCategory,
  AutomationDraftPayload,
  AutomationLanguage,
  AutomationRunStatus,
  AutomationSummary,
  AutomationTrigger,
} from '@servix/types';
import { describeCron } from '@servix/validation';
import {
  Activity,
  Box,
  Database,
  FileBarChart,
  FolderSync,
  HardDrive,
  RefreshCw,
  Terminal,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { t, tk } from '@/lib/i18n';

export const AUTOMATION_CATEGORIES: { id: AutomationCategory; label: string; icon: LucideIcon; tone: string }[] = [
  { id: 'backup', label: tk('Backup'), icon: HardDrive, tone: 'text-cyan bg-cyan/15 border-cyan/30' },
  { id: 'maintenance', label: tk('Maintenance'), icon: Wrench, tone: 'text-purple bg-purple/15 border-purple/30' },
  { id: 'updates', label: tk('Updates'), icon: RefreshCw, tone: 'text-brand-2 bg-brand/15 border-brand/30' },
  { id: 'monitoring', label: tk('Monitoring'), icon: Activity, tone: 'text-green bg-green/15 border-green/30' },
  { id: 'docker', label: tk('Docker'), icon: Box, tone: 'text-brand bg-brand/15 border-brand/30' },
  { id: 'database', label: tk('Database'), icon: Database, tone: 'text-amber bg-amber/15 border-amber/30' },
  { id: 'sync', label: tk('Sync'), icon: FolderSync, tone: 'text-cyan bg-cyan/15 border-cyan/30' },
  { id: 'reports', label: tk('Reports'), icon: FileBarChart, tone: 'text-ink-2 bg-panel-3 border-line-strong' },
  { id: 'custom', label: tk('Custom'), icon: Terminal, tone: 'text-purple bg-purple/15 border-purple/30' },
];

export function categoryMeta(category: AutomationCategory) {
  return AUTOMATION_CATEGORIES.find((c) => c.id === category) ?? AUTOMATION_CATEGORIES[AUTOMATION_CATEGORIES.length - 1]!;
}

export const RUN_STATUS_TONE: Record<AutomationRunStatus, 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'purple'> = {
  queued: 'purple',
  running: 'blue',
  success: 'green',
  failed: 'red',
  timed_out: 'amber',
  cancelled: 'gray',
  interrupted: 'amber',
  skipped: 'gray',
};

export function runStatusLabel(status: AutomationRunStatus): string {
  switch (status) {
    case 'queued':
      return t('Queued');
    case 'running':
      return t('Running');
    case 'success':
      return t('Success');
    case 'failed':
      return t('Failed');
    case 'timed_out':
      return t('Timed Out');
    case 'cancelled':
      return t('Cancelled');
    case 'interrupted':
      return t('Interrupted');
    case 'skipped':
      return t('Skipped');
  }
}

export function scheduleSummary(trigger: AutomationTrigger): string {
  if (trigger.type === 'manual') return t('Manual only');
  if (trigger.type === 'boot') return t('On boot (@reboot)');
  if (trigger.type === 'one_time') return trigger.runAt ? t('Once at {time}', { time: new Date(trigger.runAt).toLocaleString() }) : t('One-time');
  if (trigger.expression) {
    try {
      return describeCron(trigger.expression);
    } catch {
      return trigger.expression;
    }
  }
  return t('Manual only');
}

export function automationStatusBadge(a: AutomationSummary): { label: string; tone: 'green' | 'amber' | 'red' | 'blue' | 'gray' | 'purple' } {
  if (a.runningCount > 0) return { label: t('Running'), tone: 'blue' };
  if (a.state === 'draft') return { label: t('Draft'), tone: 'purple' };
  if (a.lastRun && (a.lastRun.status === 'failed' || a.lastRun.status === 'timed_out' || a.lastRun.status === 'interrupted')) {
    return { label: t('Attention'), tone: 'red' };
  }
  if (a.enabled) return { label: t('Enabled'), tone: 'green' };
  return { label: t('Disabled'), tone: 'gray' };
}

export function defaultNewDraft(defaultRunAs = 'servix'): AutomationDraftPayload {
  return {
    name: 'new-automation',
    description: '',
    category: 'custom',
    tags: [],
    language: 'bash',
    source: '#!/usr/bin/env bash\nset -euo pipefail\n\necho "Starting automation..."\n',
    trigger: {
      type: 'manual',
      expression: null,
      runAt: null,
      timezone: null,
      enabled: false,
      catchUpPolicy: 'skip',
      maxCatchUp: 1,
    },
    policy: {
      runAs: defaultRunAs,
      workingDirectory: '/tmp',
      args: [],
      variables: [],
      secretBindings: [],
      timeoutSec: 600,
      overlapPolicy: 'skip',
      maxParallel: 1,
      retryCount: 0,
      retryDelaySec: 30,
      logRetentionCount: 50,
      logRetentionDays: 30,
      maxLogBytes: 1024 * 1024,
    },
  };
}

export const LANGUAGE_LABELS: Record<AutomationLanguage, string> = {
  sh: 'POSIX Shell (sh)',
  bash: 'Bash (Shell)',
  python3: 'Python 3',
  node: 'Node.js',
};

export interface QuickTemplateItem {
  id: string;
  name: string;
  description: string;
  category: AutomationCategory;
  language: AutomationLanguage;
  schedule: string | null;
  source: string;
}

/** Built-in starter templates used in Quick Actions and the Templates tab (extended by server catalog in Phase 3). */
export const STARTER_TEMPLATES: QuickTemplateItem[] = [
  {
    id: 'cleanup-old-logs',
    name: 'Cleanup Old Log Files',
    description: 'List and remove rotated log files older than a configurable number of days.',
    category: 'maintenance',
    language: 'bash',
    schedule: '0 3 * * *',
    source: [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '',
      'LOG_DIR="${LOG_DIR:-/tmp/app-logs}"',
      'DAYS_TO_KEEP="${DAYS_TO_KEEP:-7}"',
      'DRY_RUN="${DRY_RUN:-1}"',
      '',
      'echo "Scanning $LOG_DIR for *.log files older than ${DAYS_TO_KEEP} days..."',
      'if [ ! -d "$LOG_DIR" ]; then',
      '  echo "Directory does not exist: $LOG_DIR"',
      '  exit 0',
      'fi',
      'if [ "$DRY_RUN" = "1" ]; then',
      '  find "$LOG_DIR" -maxdepth 2 -type f -name "*.log" -mtime +"$DAYS_TO_KEEP" -print',
      '  echo "Dry run complete (set DRY_RUN=0 to delete matched files)."',
      'else',
      '  find "$LOG_DIR" -maxdepth 2 -type f -name "*.log" -mtime +"$DAYS_TO_KEEP" -print -delete',
      '  echo "Log cleanup completed."',
      'fi',
      '',
    ].join('\n'),
  },
  {
    id: 'disk-health-report',
    name: 'Disk Space & Health Report',
    description: 'Check filesystem utilization across mounted partitions and warn above threshold.',
    category: 'monitoring',
    language: 'sh',
    schedule: '0 */6 * * *',
    source: [
      '#!/bin/sh',
      'set -eu',
      '',
      'THRESHOLD="${DISK_WARN_PCT:-85}"',
      'echo "Filesystem usage report ($(date -u +%Y-%m-%dT%H:%M:%SZ)):"',
      'df -hP',
      '',
      'high=$(df -P | awk -v t="$THRESHOLD" \'NR>1 { gsub(/%/, "", $5); if ($5+0 >= t) print $6 " (" $5 "%)" }\')',
      'if [ -n "$high" ]; then',
      '  echo "WARNING: High disk usage detected:"',
      '  echo "$high"',
      '  exit 1',
      'fi',
      'echo "All filesystems below ${THRESHOLD}% threshold."',
      '',
    ].join('\n'),
  },
  {
    id: 'docker-health-check',
    name: 'Docker Containers Health Check',
    description: 'Inspect running Docker containers and flag unhealthy or exited services.',
    category: 'docker',
    language: 'bash',
    schedule: '*/15 * * * *',
    source: [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '',
      'if ! command -v docker >/dev/null 2>&1; then',
      '  echo "Docker CLI is not installed on this host."',
      '  exit 1',
      'fi',
      'docker ps --format "table {{.Names}}\\t{{.Status}}\\t{{.Image}}"',
      'unhealthy=$(docker ps --filter "health=unhealthy" --format "{{.Names}}")',
      'if [ -n "$unhealthy" ]; then',
      '  echo "Unhealthy containers detected: $unhealthy"',
      '  exit 1',
      'fi',
      'echo "All monitored containers are healthy."',
      '',
    ].join('\n'),
  },
  {
    id: 'config-archive-backup',
    name: 'Config Archive Backup',
    description: 'Create a timestamped compressed tar archive of a target folder with retention.',
    category: 'backup',
    language: 'bash',
    schedule: '0 2 * * *',
    source: [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      '',
      'SOURCE_DIR="${SOURCE_DIR:-/etc/servix}"',
      'BACKUP_DIR="${BACKUP_DIR:-/tmp/servix-backups}"',
      'KEEP_COUNT="${KEEP_COUNT:-7}"',
      '',
      'mkdir -p "$BACKUP_DIR"',
      'STAMP="$(date -u +%Y%m%d-%H%M%S)"',
      'ARCHIVE="$BACKUP_DIR/backup-${STAMP}.tar.gz"',
      'tar -czf "$ARCHIVE" -C "$(dirname "$SOURCE_DIR")" "$(basename "$SOURCE_DIR")"',
      'echo "Created archive: $ARCHIVE ($(du -h "$ARCHIVE" | cut -f1))"',
      'ls -1t "$BACKUP_DIR"/backup-*.tar.gz 2>/dev/null | tail -n +"$((KEEP_COUNT + 1))" | xargs -r rm -f',
      'echo "Backup completed."',
      '',
    ].join('\n'),
  },
];
