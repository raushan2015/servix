// Author: RAUSHAN KUMAR CHAUDHARY
import Link from 'next/link';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t } from '@/lib/i18n';
import { useComputePool, useComputeSchedulerConfig, useComputeServices } from '../api/queries';
import { AppCopies } from './app-copies';
import { appControls, nodeInfo } from './model';
import { RunningContainers } from './running-containers';
import { MoveApp } from './move-app';
import { button, heading, panel } from './styles';
import { useComputeAccess } from './use-compute-access';

export function ComputeApps() {
  const { allowed, me } = useComputeAccess();
  const { isRemote, hasScope } = useActiveServer();
  const read = allowed('compute:workloads:read');
  const apps = useComputeServices(read);
  const sched = useComputeSchedulerConfig(allowed('compute:assistance:monitor'));
  const config = !sched.isError ? sched.data : undefined;
  const move = !isRemote && allowed('compute:migrations:manage') && allowed('compute:migrations:read');
  const pool = useComputePool(move);
  const peers = pool.data?.nodes.filter(n => !n.isLocal && n.peerId && nodeInfo(n, t).online) ?? [];
  const docker = me?.permissions.includes('server:read') && me.areas.includes('docker') && (!isRemote || hasScope('docker:read'));
  return <>
    {docker && <RunningContainers peers={peers} revision={config?.configRevision}
      canMove={move && !!me?.permissions.includes('server:manage')} enabled={!!config?.migrationEnabled && !!config.resourceSharingEnabled} />}
    <p>{t('Keep important apps online by running extra copies on connected servers.')}</p>
    {!read || apps.isError ? <p>{t('Apps unavailable')}</p> : !apps.data ? <p>{t('Loading…')}</p>
      : !apps.data.length ? <section className={panel}>
        <h2 className={heading}>{t('Copies on other servers')}</h2>
        <p>{t('An administrator can register apps that do not store data on this server.')}</p>
      </section> : apps.data.map(app => {
        const { remote, max, ready } = appControls(app, config);
        return <section key={app.id} className={panel}>
          <div className="flex flex-wrap justify-between gap-3">
            <h2 className={heading}>{app.name}</h2>
            <span>{app.enabled ? t('Healthy copies · {count}', { count: app.healthyReplicaCount }) : t('Disabled')}</span>
          </div>
          {app.enabled && (!ready ? <Link className="text-brand-2" href="/compute/scheduler">{t('Review settings for running copies on other servers')}</Link> :
            <div className="grid gap-5 md:grid-cols-2">
              {allowed('compute:services:manage') && <AppCopies key={remote} app={app} remote={remote} max={max} />}
              {move && config?.migrationEnabled && <MoveApp key={config.configRevision} targetId={app.id} peers={peers} revision={config.configRevision} />}
            </div>)}
        </section>;
      })}
    <div className="flex flex-wrap gap-3">
      <Link className={button} href="/compute/services">{t('App settings')}</Link>
      <Link className={button} href="/compute/migrations">{t('Move history')}</Link>
    </div>
  </>;
}
