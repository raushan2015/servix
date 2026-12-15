// Author: RAUSHAN KUMAR CHAUDHARY
import { Edit3, FileCode2, Settings } from 'lucide-react';
import Link from 'next/link';
import { Panel } from '../../components/panel';
import { t } from '@/lib/i18n';

const link = 'inline-flex h-[1.85rem] shrink-0 items-center gap-[0.4rem] rounded-[0.35rem] border border-line-strong bg-[#071d39] px-[0.7rem] text-[0.74rem] font-medium text-ink hover:border-brand/60';

/** Where the other low-level settings live. */
export function CustomConfiguration() {
  return (
    <Panel title={t('Related Settings')} subtitle={t('Other low-level configuration of this server.')} icon={FileCode2} tight>
      <div className="flex flex-col gap-[0.7rem] px-[0.8rem] py-[0.6rem]">
        <div className="flex items-center justify-between gap-[1rem]">
          <div>
            <p className="text-[0.8rem] font-medium text-white">{t('Environment Variables')}</p>
            <p className="text-[0.68rem] text-ink-2">{t('System-wide variables in /etc/environment')}</p>
          </div>
          <Link href="/server/settings/system" className={link}>
            <Settings className="h-[0.85rem] w-[0.85rem]" /> {t('Manage Variables')}
          </Link>
        </div>
        <div className="flex items-center justify-between gap-[1rem]">
          <div>
            <p className="text-[0.8rem] font-medium text-white">{t('Configuration Files')}</p>
            <p className="text-[0.68rem] text-ink-2">{t('Edit any file under /etc, with history')}</p>
          </div>
          <Link href="/server/settings/configuration-files" className={link}>
            <Edit3 className="h-[0.85rem] w-[0.85rem]" /> {t('Open Editor')}
          </Link>
        </div>
        <div className="flex items-center justify-between gap-[1rem]">
          <div>
            <p className="text-[0.8rem] font-medium text-white">{t('Boot & Kernel')}</p>
            <p className="text-[0.68rem] text-ink-2">{t('Kernel modules, boot loader and boot parameters')}</p>
          </div>
          <Link href="/server/settings/boot-kernel" className={link}>
            <Settings className="h-[0.85rem] w-[0.85rem]" /> {t('Open')}
          </Link>
        </div>
      </div>
    </Panel>
  );
}
