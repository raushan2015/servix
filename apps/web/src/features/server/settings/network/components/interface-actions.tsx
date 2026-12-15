// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetInterface } from '@servix/types';
import { Ban, FileText, Pencil, Power, RefreshCw, Settings, SquareTerminal } from 'lucide-react';
import { Btn } from '../../components/btn';
import { t } from '@/lib/i18n';

export type DetailAction = 'toggle' | 'restart' | 'edit' | 'logs' | 'terminal' | 'advanced';

/** Interface Actions under the interface details. */
export function InterfaceActions({ i, canManage, busy, onAction }: { i: NetInterface | undefined; canManage: boolean; busy: DetailAction | null; onAction: (a: DetailAction) => void }) {
  const own = canManage && !!i && !i.managedBy && i.kind !== 'loopback';
  const ic = 'h-[0.95rem] w-[0.95rem] shrink-0';
  return (
    <div className="shrink-0 px-[0.7rem] pb-[0.7rem]">
      <p className="mb-[0.55rem] text-[0.82rem] font-medium text-white">{t('Interface Actions')}</p>
      <div className="grid grid-cols-[7.5rem_8.6rem_minmax(0,1fr)] gap-x-[0.8rem]">
        {i?.adminUp !== false ? (
          <Btn size="md" variant="danger" disabled={!own || !!busy} onClick={() => onAction('toggle')} icon={<Ban className={ic} />}>
            {t('Disable')}
          </Btn>
        ) : (
          <Btn size="md" variant="success" disabled={!own || !!busy} onClick={() => onAction('toggle')} icon={<Power className={ic} />}>
            {t('Enable')}
          </Btn>
        )}
        <Btn size="md" variant="primary" disabled={!own || !i?.adminUp || !!busy} onClick={() => onAction('restart')} icon={<RefreshCw className={`${ic} ${busy === 'restart' ? 'animate-spin' : ''}`} />}>
          {t('Restart')}
        </Btn>
        <Btn size="md" disabled={!i || !!busy} onClick={() => onAction('edit')} icon={<Pencil className={ic} />}>
          {t('Edit Configuration')}
        </Btn>
      </div>
      <div className="mt-[0.6rem] grid grid-cols-[7.5rem_10.3rem_minmax(0,1fr)] gap-x-[0.8rem]">
        <Btn size="md" disabled={!i} onClick={() => onAction('logs')} icon={<FileText className={ic} />}>
          {t('View Logs')}
        </Btn>
        <Btn size="md" disabled={!canManage} onClick={() => onAction('terminal')} icon={<SquareTerminal className={ic} />}>
          {t('Open in Terminal')}
        </Btn>
        <Btn size="md" disabled={!i} onClick={() => onAction('advanced')} icon={<Settings className={ic} />}>
          {t('Advanced Settings')}
        </Btn>
      </div>
    </div>
  );
}
