// Author: RAUSHAN KUMAR CHAUDHARY
import { ServerPlus } from 'lucide-react';
import Link from 'next/link';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t } from '@/lib/i18n';
import { useComputePool } from '../api/queries';
import { nodeInfo } from './model';
import { button, heading, panel, primary } from './styles';

export function ServerList({ compact = false }: { compact?: boolean }) {
  const { activeId, selectServer, trustedPeers, canConnectRequest, openAddServer, canConnectRead } = useActiveServer();
  const pool = useComputePool();
  const nodes = pool.data?.nodes ?? [];
  return <div className={compact ? panel : 'grid items-start gap-5 md:grid-cols-[3fr_2fr]'}>
    <section className={compact ? '' : panel}>
      {compact ? <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className={heading}>{t('Your servers')}</h2>
        <Link className="text-brand-2" href="/compute/servers">{t('View all')}</Link>
      </div> : <p>{t('Connected servers can help each other when one gets busy.')}</p>}
      {pool.isError ? <button className={button} onClick={() => void pool.refetch()}>{t('Retry')}</button>
        : pool.isPending ? <p>{t('Loading…')}</p> : !nodes.length ? <p>{t('No servers found')}</p> :
        <ul className="divide-y divide-line-strong/70">
          {nodes.slice(0, compact ? 3 : undefined).map(n => {
            const info = nodeInfo(n, t);
            const target = n.isLocal ? 'local' : n.peerId;
            const selected = target === activeId;
            const peer = trustedPeers.find(p => p.id === target);
            return <li key={n.installationId} className="space-y-2 py-3">
              <div className="flex items-center gap-3">
                <span className={'size-2.5 shrink-0 rounded-full ' + (info.online ? 'bg-green' : 'bg-amber')} />
                <div className="mr-auto"><strong className="block text-ink">{n.serverName}</strong>
                  <span className="text-sm">{selected ? t('Selected') : n.isLocal ? t('Local server') : t('Connected server')}</span>
                </div>
                <span className={info.online ? 'text-green' : 'text-amber'}>{info.state}</span>
              </div>
              {!compact && <>
                {info.hardware && <p>{info.hardware}</p>}<p>{info.sharing}</p>
                {!selected && target && (n.isLocal || (peer && info.online)) &&
                  <button className={button} onClick={() => selectServer(target)}>{t('Select server')}</button>}
              </>}
            </li>;
          })}
        </ul>}
    </section>
    {!compact && canConnectRead && <section className={panel}>
      <ServerPlus className="size-7 text-brand-2" />
      <h2 className={heading}>{canConnectRequest ? t('Add a server') : t('Connections')}</h2>
      <p>{t('Both servers must approve the connection before they can work together.')}</p>
      <div className="flex flex-wrap gap-3">
        {canConnectRequest && <button className={primary} onClick={() => openAddServer()}>{t('Connect server')}</button>}
        <Link className={button} href="/settings/servix-connect">{t('Manage connections')}</Link>
      </div>
      <Link className="block text-brand-2" href="/settings/servix-connect?tab=discover">{t('Find servers on my network')}</Link>
    </section>}
  </div>;
}
