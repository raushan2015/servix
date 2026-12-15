// Author: RAUSHAN KUMAR CHAUDHARY
import { Box, RefreshCw } from 'lucide-react';
import { IconTile } from '@/features/server/settings/components/icon-tile';
import { t } from '@/lib/i18n';

/** Regenerate the initramfs of every installed kernel (update-initramfs, dracut, mkinitcpio…); the subtitle is the action. */
export function InitramfsCard({ tool, busy, canManage, onRegenerate }: { tool: string | null | undefined; busy: boolean; canManage: boolean; onRegenerate: () => void }) {
  const can = !!tool && canManage && !busy;
  return (
    <section className="flex min-w-0 items-center gap-[0.7rem] rounded-card border border-line bg-panel px-[0.7rem] [grid-area:initramfs]">
      <IconTile icon={Box} size="sm" />
      <div className="min-w-0">
        <h2 className="truncate text-[0.84rem] font-semibold text-white">{t('Initramfs Management')}</h2>
        <button type="button" disabled={!can} onClick={onRegenerate} title={tool ? t('Runs {tool} for every installed kernel', { tool }) : t('No initramfs generator (update-initramfs, dracut, mkinitcpio, mkinitfs) found')} className="flex max-w-full items-center gap-[0.25rem] text-left text-[0.62rem] text-ink-2 enabled:hover:text-link disabled:cursor-not-allowed">
          <RefreshCw className={`h-[0.65rem] w-[0.65rem] shrink-0 ${busy ? 'animate-spin' : ''}`} />
          <span className="truncate">{busy ? t('Regenerating…') : t('Regenerate initramfs for installed kernels.')}</span>
        </button>
      </div>
    </section>
  );
}
