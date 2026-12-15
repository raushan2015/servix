// Author: RAUSHAN KUMAR CHAUDHARY
import type { MacProfile } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../../components/btn';
import { t } from '@/lib/i18n';

export function ProfilesDialog({ profiles, onClose }: { profiles: MacProfile[]; onClose: () => void }) {
  return (
    <Dialog title={t('AppArmor profiles ({length})', { length: profiles.length })} width="44rem" onClose={onClose} footer={<Btn size="md" onClick={onClose}>{t('Close')}</Btn>}>
      <table className="w-full text-left text-[0.78rem]">
        <thead className="text-ink-2">
          <tr>
            <th className="font-normal">{t('Profile')}</th>
            <th className="font-normal">{t('Mode')}</th>
            <th className="font-normal">{t('File')}</th>
          </tr>
        </thead>
        <tbody className="text-ink">
          {profiles.map((p) => (
            <tr key={p.name}>
              <td className="py-[0.15rem] text-white">{p.name}</td>
              <td className="capitalize">{p.mode}</td>
              <td className="text-ink-2">{p.file ?? '(loaded by its application)'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Dialog>
  );
}
