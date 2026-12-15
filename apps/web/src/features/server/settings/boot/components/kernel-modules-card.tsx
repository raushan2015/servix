// Author: RAUSHAN KUMAR CHAUDHARY
import { Puzzle } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

export function KernelModulesCard({ canManage, onList, onLoad }: { canManage: boolean; onList: () => void; onLoad: () => void }) {
  return (
    <Panel icon={Puzzle} title={t('Kernel Modules')} subtitle={t('Manage kernel modules.')} compact className="[grid-area:modules]">
      <div className="mx-[0.6rem] mt-[0.5rem] mb-[0.55rem] grid grid-cols-2 gap-[0.5rem]">
        <Btn size="sm" className="!h-[1.9rem] !text-[0.7rem]" onClick={onList}>
          {t('List Modules')}
        </Btn>
        <Btn size="sm" className="!h-[1.9rem] !text-[0.7rem]" disabled={!canManage} onClick={onLoad}>
          {t('Load/Unload Module')}
        </Btn>
      </div>
    </Panel>
  );
}
