// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HealthCheckResult } from '@servix/types';
import { Activity, Brush, Database, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useHealthCheck } from '@/features/systems/api/actions/use-health-check';
import { useBackupNow } from '../api/actions/use-backup-now';
import { useClearCache } from '../api/actions/use-clear-cache';
import { t } from '@/lib/i18n';

/** Clear Cache · System Health Check · Backup Now · Manage API Keys — all real. */
export function SettingsQuickActions() {
  const clear = useClearCache();
  const health = useHealthCheck();
  const backup = useBackupNow();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const btn = 'flex h-[2.15rem] items-center justify-center gap-[0.3rem] rounded-[0.4rem] border border-line-strong bg-panel-2/70 px-[0.3rem] text-[0.68rem] whitespace-nowrap text-ink hover:border-brand/60 disabled:opacity-60';

  return (
    <section className="rounded-card border border-line bg-panel px-[1rem] pt-[0.85rem] pb-[0.8rem]">
      <h2 className="text-[0.95rem] font-semibold text-white">{t('Quick Actions')}</h2>
      <div className="mt-[0.7rem] grid grid-cols-2 gap-[0.45rem]">
        <button type="button" className={btn} disabled={clear.isPending} onClick={() => clear.mutate(undefined, { onSuccess: () => setNote({ ok: true, text: t('Cache cleared.') }) })}>
          <Brush className="h-[0.95rem] w-[0.95rem]" /> {clear.isPending ? t('Clearing…') : t('Clear Cache')}
        </button>
        <button
          type="button"
          className={btn}
          disabled={health.isPending}
          onClick={() =>
            health.mutate('control-plane-api', {
              onSuccess: (r: HealthCheckResult) => setNote({ ok: r.ok, text: t('Health check {v1}: {length}/{length2} OK', { v1: r.ok ? 'passed' : 'found issues', length: r.checks.filter((c) => c.ok).length, length2: r.checks.length }) }),
              onError: (e) => setNote({ ok: false, text: e.message }),
            })
          }
        >
          <Activity className="h-[0.95rem] w-[0.95rem]" /> {health.isPending ? t('Checking…') : t('System Health Check')}
        </button>
        <button type="button" className={btn} disabled={backup.isPending} onClick={() => backup.mutate(undefined, { onSuccess: () => setNote({ ok: true, text: t('Backup downloaded.') }) })}>
          <Database className="h-[0.95rem] w-[0.95rem]" /> {backup.isPending ? t('Exporting…') : t('Backup Now')}
        </button>
        <Link href="/profile?tab=api" className={btn}>
          <KeyRound className="h-[0.95rem] w-[0.95rem]" /> {t('Manage API Keys')}
        </Link>
      </div>
      {note && (
        <p role="status" className={`mt-[0.5rem] text-[0.7rem] ${note.ok ? 'text-green' : 'text-amber'}`}>
          {note.text}
        </p>
      )}
    </section>
  );
}
