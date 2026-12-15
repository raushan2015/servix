// Author: RAUSHAN KUMAR CHAUDHARY
import { BookOpen, Link2, Search, SquareTerminal, Workflow } from 'lucide-react';
import { Btn } from '@/features/server/settings/components/btn';
import { Panel } from '@/features/server/settings/components/panel';
import { t } from '@/lib/i18n';

export type RelatedAction = 'similar' | 'service' | 'terminal' | 'docs';

export function RelatedActionsCard({ enabled, canManage, onAction }: { enabled: boolean; canManage: boolean; onAction: (a: RelatedAction) => void }) {
  const cls = '!h-[1.8rem] !justify-start !text-[0.72rem]';
  const i = 'h-[0.95rem] w-[0.95rem]';
  return (
    <Panel icon={Workflow} title={t('Related Actions')} compact>
      <div className="mx-[0.6rem] mt-[0.3rem] mb-[0.5rem] grid grid-cols-2 gap-[0.4rem]">
        <Btn size="md" className={cls} disabled={!enabled} onClick={() => onAction('similar')} icon={<Search className={i} />}>
          {t('Search Similar Logs')}
        </Btn>
        <Btn size="md" className={cls} disabled={!enabled} onClick={() => onAction('service')} icon={<Link2 className={i} />}>
          {t('View Service')}
        </Btn>
        <Btn size="md" className={cls} disabled={!canManage} onClick={() => onAction('terminal')} icon={<SquareTerminal className={i} />}>
          {t('Open in Terminal')}
        </Btn>
        <Btn size="md" className={cls} disabled={!enabled} onClick={() => onAction('docs')} icon={<BookOpen className={i} />}>
          {t('View Documentation')}
        </Btn>
      </div>
    </Panel>
  );
}
