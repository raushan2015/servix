// Author: RAUSHAN KUMAR CHAUDHARY
import { Plus, Wrench } from 'lucide-react';
import { Btn } from '../../components/btn';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

/** Custom Service: create a systemd unit for an application. */
export function CustomServiceCard({ canCreate, reason, onCreate }: { canCreate: boolean; reason?: string; onCreate: () => void }) {
  return (
    <Panel icon={Wrench} title={t('Custom Service')} subtitle={t('Create a new systemd service for custom applications.')} compact>
      <div className="flex flex-1 items-center px-[0.7rem] pb-[0.2rem]">
        <Btn size="md" variant="primary" className="w-full" disabled={!canCreate} title={reason} onClick={onCreate} icon={<Plus className="h-[0.95rem] w-[0.95rem]" />}>
          {t('Create Service')}
        </Btn>
      </div>
    </Panel>
  );
}
