// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeNodeSummary } from '@servix/types';
import { Box, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useContainers } from '@/features/server-docker/api/queries';
import { t } from '@/lib/i18n';
import { containerMoveNotice } from './model';
import { MoveApp } from './move-app';
import { button, heading, panel } from './styles';

export function RunningContainers({ peers, revision, canMove, enabled }: {
  peers: ComputeNodeSummary[]; revision?: number; canMove: boolean; enabled: boolean;
}) {
  const containers = useContainers();
  const [selected, select] = useState('');
  const running = containers.data?.filter(c => c.state === 'running');
  return <section className={panel}>
    <h2 className={heading + ' flex items-center gap-2 max-sm:text-base'}>
      <Box className="size-6 shrink-0 text-brand-2 max-sm:hidden" />{t('Running Docker containers')}
      {!containers.isError && running && <span className="rounded-full bg-nav-pill px-3 py-1 text-base text-brand-2">{running.length}</span>}
    </h2>
    {containers.isError ? <div className="flex flex-wrap items-center gap-3">
      {t('Could not load containers')}<button className={button} onClick={() => void containers.refetch()}>{t('Retry')}</button>
    </div> : !running ? <p>{t('Loading…')}</p> : !running.length ? <p>{t('No Docker containers are running.')}</p> :
      <ul className="grid gap-2 md:grid-cols-2">
        {running.map(c => {
          const expanded = canMove && selected === c.id;
          const name = <><span className="size-2.5 shrink-0 rounded-full bg-green" /><strong className="min-w-0 text-ink">{c.name}</strong></>;
          return <li key={c.id} className={'min-w-0 rounded-xl border bg-field ' + (expanded ? 'col-span-full border-brand' : 'border-line-strong/70')}>
            {canMove ? <button aria-expanded={expanded} onClick={() => select(expanded ? '' : c.id)}
              className="flex flex-nowrap! h-full w-full items-center gap-3 rounded-xl p-4 text-start hover:bg-nav-pill aria-expanded:h-auto">
              {name}<ChevronDown className={'ms-auto size-5 shrink-0 ' + (expanded ? 'rotate-180' : '')} />
            </button> : <div className="flex items-center gap-3 p-4">{name}</div>}
            {expanded && <div className="border-t border-line-strong p-4">
              {enabled && revision != null ? <MoveApp key={revision} targetId={c.id} containerName={c.name} peers={peers} revision={revision} /> :
                <div className="space-y-2">
                  <h3 className="font-semibold text-ink">{t('Move {name}', { name: c.name })}</h3>
                  <p>{containerMoveNotice(t)}</p>
                  <Link className="text-brand-2" href="/compute/scheduler">{t('Enable sharing and app moves in settings to move this container.')}</Link>
                </div>}
            </div>}
          </li>;
        })}
      </ul>}
  </section>;
}
