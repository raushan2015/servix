// Author: RAUSHAN KUMAR CHAUDHARY
import { RotateCw } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

export function RecoveryCard({ hasRecovery, canManage, onRecovery, onAdvanced }: { hasRecovery: boolean; canManage: boolean; onRecovery: () => void; onAdvanced: () => void }) {
  return (
    <Panel icon={RotateCw} title={t('Recovery Options')} subtitle={t('Advanced recovery and troubleshooting options.')} compact className="[grid-area:recovery]">
      <div className="mx-[0.6rem] mt-[0.45rem] mb-[0.5rem] grid grid-cols-1 lg:grid-cols-[1.1fr_1fr] gap-[0.5rem]">
        <Btn variant="amber" size="sm" className="!h-[1.8rem] !px-[0.3rem] !text-[0.64rem]" disabled={!hasRecovery || !canManage} title={hasRecovery ? t('Reboot once into the recovery entry') : t('The boot menu has no recovery entry')} onClick={onRecovery}>
          {t('Boot to Recovery Mode')}
        </Btn>
        <Btn size="sm" className="!h-[1.8rem] !px-[0.3rem] !text-[0.64rem]" disabled={!canManage} onClick={onAdvanced}>
          {t('Advanced Options')}
        </Btn>
      </div>
    </Panel>
  );
}
