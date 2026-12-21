// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeRegisteredServiceView } from '@servix/types';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { useScaleComputeService } from '../api/actions/use-phase5-actions';
import { button, primary } from './styles';

export function AppCopies({ app, remote, max }: { app: ComputeRegisteredServiceView; remote: number; max: number }) {
  const [count, setCount] = useState(remote);
  const scale = useScaleComputeService();
  return <div className="space-y-3">
    <h3 className="font-semibold text-ink">{t('Copies on other servers')}</h3>
    <div className="flex flex-wrap items-center gap-4">
      <button className={button} aria-label={t('Fewer copies')} disabled={!count || scale.isPending} onClick={() => setCount(count - 1)}>−</button>
      <output>{count}</output>
      <button className={button} aria-label={t('More copies')} disabled={count >= max || scale.isPending} onClick={() => setCount(count + 1)}>+</button>
      <button className={primary} disabled={count === remote || count > max || scale.isPending}
        onClick={() => scale.mutate({ id: app.id, input: { desiredRemoteReplicas: count, drainAction: 'drain' } })}>{t('Apply changes')}</button>
    </div>
    {scale.isError && <p role="alert" className="text-amber">{scale.error.message}</p>}
    {scale.isSuccess && <p role="status">{t('Request sent. Check the number of healthy copies.')}</p>}
  </div>;
}
