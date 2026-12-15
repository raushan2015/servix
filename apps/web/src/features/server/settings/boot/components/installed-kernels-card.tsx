// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BootKernel } from '@servix/types';
import { Plus, RefreshCw, UserRound } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { Badge, StatusDot } from '@/features/server/settings/components/status-dot';
import { shortDate } from '@/features/server/settings/settings-format';
import { KernelRowMenu, type KernelAction } from './kernel-row-menu';
import { t } from '@/lib/i18n';

const COLS = 'grid grid-cols-[2.2rem_minmax(0,1.25fr)_6.4rem_7.4rem_5.8rem_minmax(0,1fr)_3.2rem] max-lg:min-w-[42rem] items-center';

/** Installed kernels: type, install date, running/default state, Set Default and a row menu. */
export function InstalledKernelsCard({
  kernels,
  loading,
  selected,
  canInstall,
  busy,
  onSelect,
  onRefresh,
  onInstall,
  onSetDefault,
  onAction,
}: {
  kernels: BootKernel[];
  loading: boolean;
  selected: string | null;
  canInstall: boolean;
  busy: string | null;
  onSelect: (v: string) => void;
  onRefresh: () => void;
  onInstall: () => void;
  onSetDefault: (k: BootKernel) => void;
  onAction: (k: BootKernel, a: KernelAction) => void;
}) {
  return (
    <Panel
      icon={UserRound}
      title={t('Installed Kernels')}
      subtitle={t('Manage installed kernel versions and set the default kernel.')}
      className="[grid-area:kernels]"
      actions={
        <>
          <Btn aria-label={t('Refresh kernels')} className="!h-[2.2rem] !w-[2.2rem] !px-0" onClick={onRefresh} icon={<RefreshCw className="h-[1rem] w-[1rem]" />} />
          <Btn variant="primary" size="md" disabled={!canInstall} title={canInstall ? undefined : t('Kernels on this server are not managed by a supported package manager')} onClick={onInstall} icon={<Plus className="h-[1rem] w-[1rem]" />}>
            {t('Install Kernel')}
          </Btn>
        </>
      }
    >
      <div className="mx-[0.55rem] mt-[0.45rem] mb-[0.5rem] flex min-h-0 flex-1 flex-col rounded-[0.4rem] border border-line-soft">
        <div role="row" className={`${COLS} h-[2rem] shrink-0 border-b border-line-soft pr-[0.4rem] text-[0.76rem] text-ink-2`}>
          <span />
          <span>{t('Version')}</span>
          <span>{t('Type')}</span>
          <span>{t('Install Date')}</span>
          <span>{t('Status')}</span>
          <span />
          <span className="text-right">{t('Actions')}</span>
        </div>
        <div role="radiogroup" aria-label={t('Kernel')} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          {loading && <p className="p-[0.8rem] text-[0.78rem] text-ink-2">{t('Reading kernels…')}</p>}
          {kernels.map((k) => (
            <div key={k.version} role="row" className={`${COLS} h-[2.2rem] border-b border-line-soft pr-[0.4rem] text-[0.78rem] last:border-0 ${selected === k.version ? 'bg-brand/5' : ''}`}>
              <span className="flex justify-center">
                <input type="radio" name="kernel" aria-label={k.version} checked={selected === k.version} onChange={() => onSelect(k.version)} className="h-[0.85rem] w-[0.85rem] accent-brand-deep" />
              </span>
              <span className="truncate text-white">{k.version}</span>
              <span>
                <Badge tone="blue">{k.type}{k.running ? t(' (Current)') : ''}</Badge>
              </span>
              <span className="text-ink">{shortDate(k.installedAt)}</span>
              <span>
                <StatusDot tone="green">{k.running ? t('Running') : t('Installed')}</StatusDot>
              </span>
              <span>
                {k.isDefault ? (
                  <Badge tone="green" solid>
                    {t('Default')}
                  </Badge>
                ) : (
                  <Btn size="xs" className="!h-[1.6rem] w-[5.2rem]" disabled={!k.entryId || busy === k.version} title={k.entryId ? undefined : t('No boot menu entry for this kernel')} onClick={() => onSetDefault(k)}>
                    {busy === k.version ? t('Setting…') : t('Set Default')}
                  </Btn>
                )}
              </span>
              <span className="flex justify-end">
                <KernelRowMenu k={k} canRemove={canInstall} onAction={(a) => onAction(k, a)} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </Panel>
  );
}
