// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeNodeSummary } from '@servix/types';
import { useState } from 'react';
import { t } from '@/lib/i18n';
import { useDryRunMigration, useExecuteMigration } from '../api/actions/use-phase5-actions';
import { containerMoveNotice, moveInput } from './model';
import { button, primary } from './styles';

export function MoveApp({ targetId, containerName, peers, revision }: { targetId: string; containerName?: string; peers: ComputeNodeSummary[]; revision: number }) {
  const [id, setId] = useState('');
  const check = useDryRunMigration();
  const move = useExecuteMigration();
  const target = peers.find(p => p.peerId === id);
  const input = moveInput(targetId, id, revision, containerName ? 'container' : 'service');
  const busy = check.isPending || move.isPending;
  return <div className="space-y-3">
    <h3 className="font-semibold text-ink">{containerName ? t('Move {name}', { name: containerName }) : t('Move an app')}</h3>
    {containerName && <p>{containerMoveNotice(t)}</p>}
    <p>{t('Stop the old copy only after the new one is working.')}</p>
    {move.isPending && <p role="status">{t('Moving the app…')}</p>}
    <div className="flex flex-wrap gap-2">
      <select aria-label={t('Destination server')} disabled={busy} className={button + ' max-w-full'} value={target ? id : ''}
        onChange={e => { setId(e.target.value); check.reset(); move.reset(); }}>
        <option value="">{peers.length ? t('Choose a server') : t('No other servers online')}</option>
        {peers.map(p => <option key={p.peerId} value={p.peerId!}>{p.serverName}</option>)}
      </select>
      <button className={button} disabled={busy || !target} onClick={() => { move.reset(); check.mutate(input); }}>{t('Check first')}</button>
      {target && check.data?.compatible && <button className={primary} disabled={busy || move.isSuccess} onClick={() => move.mutate(input)}>
        {t('Move to {name}', { name: target.serverName })}</button>}
    </div>
    {check.data && !check.data.compatible && <p className="text-amber">{check.data.reason}</p>}
    {(check.error || move.error) && <p role="alert" className="text-amber">{(check.error ?? move.error)?.message}</p>}
    {move.data && move.data.state !== 'completed' && <p role="status">{move.data.error || t('Check move history for the result.')}</p>}
    {move.data?.state === 'completed' && <p role="status">{t('Move complete')}</p>}
  </div>;
}
