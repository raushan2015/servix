// Author: RAUSHAN KUMAR CHAUDHARY
import { Eye, FileText, Pencil, RotateCcw } from 'lucide-react';
import { Btn } from '../../components/btn';
import { IconTile } from '../../components/icon-tile';
import { t } from '@/lib/i18n';

/** SSH Configuration File: view, edit (checked with sshd -t) or reset sshd_config. */
export function SshConfigFileCard({ path, canManage, hasDefault, onView, onEdit, onReset }: { path: string; canManage: boolean; hasDefault: boolean; onView: () => void; onEdit: () => void; onReset: () => void }) {
  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-3 flex min-w-0 items-center gap-[0.8rem] rounded-card border border-line bg-panel px-[0.8rem]">
      <IconTile icon={FileText} size="md" />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[0.95rem] font-semibold text-white">{t('SSH Configuration File')}</h2>
        <p className="truncate text-[0.7rem] text-ink-2">{t('Advanced SSH daemon configuration.')}</p>
      </div>
      <div className="flex shrink-0 flex-col items-start gap-[0.3rem]">
        <span className="text-[0.7rem] text-ink">{path}</span>
        <div className="flex gap-[0.5rem]">
          <Btn disabled={!canManage} onClick={onView} icon={<Eye className="h-[0.85rem] w-[0.85rem]" />}>
            {t('View File')}
          </Btn>
          <Btn disabled={!canManage} onClick={onEdit} icon={<Pencil className="h-[0.85rem] w-[0.85rem]" />}>
            {t('Edit File')}
          </Btn>
          <Btn disabled={!canManage || !hasDefault} onClick={onReset} icon={<RotateCcw className="h-[0.85rem] w-[0.85rem]" />}>
            {t('Reset to Default')}
          </Btn>
        </div>
      </div>
    </section>
  );
}
