// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { PackageOp } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { Btn } from '../../components/btn';
import { dateTime } from '../../settings-format';
import { t } from '@/lib/i18n';

/** Every package operation the package manager's own history log holds. */
export function PackageHistoryDialog({ history, onClose }: { history: PackageOp[]; onClose: () => void }) {
  return (
    <Dialog title={t('Package History')} subtitle={t("{length} operations from the package manager's log", { length: history.length })} width="48rem" onClose={onClose} footer={<Btn size="md" onClick={onClose}>{t('Close')}</Btn>}>
      <div className="max-h-[28rem] overflow-y-auto rounded-[0.4rem] border border-line">
        <table className="w-full text-left text-[0.8rem]">
          <thead className="sticky top-0 bg-[#0a1e3d] text-ink-2">
            <tr className="h-[2rem]">
              <th className="pl-[0.7rem] font-normal">{t('Action')}</th>
              <th className="font-normal">{t('Package')}</th>
              <th className="font-normal">{t('Version')}</th>
              <th className="font-normal">{t('Status')}</th>
              <th className="pr-[0.7rem] font-normal">{t('Date')}</th>
            </tr>
          </thead>
          <tbody>
            {history.map((op, i) => (
              <tr key={i} className="h-[2rem] border-t border-line text-ink">
                <td className="pl-[0.7rem] capitalize">{op.action}</td>
                <td className="text-white">{op.package}</td>
                <td className="font-mono text-[0.72rem]">{op.version ?? '—'}</td>
                <td className={op.ok ? 'text-green' : 'text-red'}>{op.ok ? t('Success') : t('Failed')}</td>
                <td className="pr-[0.7rem] whitespace-nowrap text-ink-2">{dateTime(op.at)}</td>
              </tr>
            ))}
            {!history.length && (
              <tr>
                <td colSpan={5} className="py-[1.2rem] text-center text-muted">
                  {t('The package manager has no history yet.')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}
