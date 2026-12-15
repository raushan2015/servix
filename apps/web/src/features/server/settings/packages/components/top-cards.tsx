// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PackagesOverview } from '@servix/types';
import { Database, FileText, Package, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Panel } from '@servix/ui';
import { bytes } from '../../settings-format';
import { t } from '@/lib/i18n';

export function TopCards({ data }: { data: PackagesOverview }) {
  const { updates, installed, toolName, disk } = data;
  
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      <Panel className="flex items-center gap-4 p-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-teal-500/10 text-teal-500">
          <RefreshCw className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-xs font-medium text-ink-2">{t('Available Updates')}</h3>
          <p className="text-2xl font-semibold text-ink">{updates.available ?? 0}</p>
          <p className="text-xs text-ink-2">{updates.available ? t('Updates pending') : t('All packages updated')}</p>
        </div>
      </Panel>

      <Panel className="flex items-center gap-4 p-4">
        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ${updates.security ? 'bg-red/10 text-red' : 'bg-red/10 text-red/60'}`}>
          {updates.security ? <ShieldAlert className="h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
        </div>
        <div>
          <h3 className="text-xs font-medium text-ink-2">{t('Security Updates')}</h3>
          <p className="text-2xl font-semibold text-ink">{updates.security ?? 0}</p>
          <p className="text-xs text-ink-2">{updates.security ? t('Action recommended') : t('No security updates')}</p>
        </div>
      </Panel>

      <Panel className="flex items-center gap-4 p-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
          <Package className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-xs font-medium text-ink-2">{t('Installed Packages')}</h3>
          <p className="text-2xl font-semibold text-ink">{installed?.toLocaleString() ?? 0}</p>
          <p className="text-xs text-ink-2">{t('Total installed')}</p>
        </div>
      </Panel>

      <Panel className="flex items-center gap-4 p-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-500">
          <FileText className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-xs font-medium text-ink-2">{toolName?.split(' ')[0] ?? 'APT'} {t('Version')}</h3>
          <p className="text-2xl font-semibold text-ink">{toolName?.split(' ')[1] ?? data.toolVersion ?? t('Unknown')}</p>
          <p className="text-xs text-ink-2">{data.os.pretty}</p>
        </div>
      </Panel>

      <Panel className="flex items-center gap-4 p-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-500">
          <Database className="h-6 w-6" />
        </div>
        <div>
          <h3 className="text-xs font-medium text-ink-2">{t('Free Disk Space')}</h3>
          <p className="text-2xl font-semibold text-ink">{disk ? bytes(disk.freeBytes) : t('Unknown')}</p>
          <p className="text-xs text-ink-2">/ ({disk?.mount ?? t('root partition')})</p>
        </div>
      </Panel>
    </div>
  );
}
