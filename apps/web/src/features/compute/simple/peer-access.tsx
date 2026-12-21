// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputePeerGrantView } from '@servix/types';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/form/confirm-dialog';
import { useActiveServer } from '@/features/connect/active-server-context';
import { t } from '@/lib/i18n';
import { useUpsertComputePeerGrant } from '../api/actions/use-upsert-peer-grant';
import { acceptsContainers, changeContainerGrant, revokeInput } from './model';

export function PeerAccess({ grant, edit, manageMoves }: { grant: ComputePeerGrantView; edit: boolean; manageMoves: boolean }) {
  const { activeServer } = useActiveServer();
  const [confirm, setConfirm] = useState(false);
  const change = useUpsertComputePeerGrant();
  return <div className="flex flex-wrap items-center justify-between gap-2">
    <span>{grant.peerDisplayName} · {t('Allowed')}</span>
    {edit && <button className="min-h-10 text-amber" disabled={change.isPending} onClick={() => setConfirm(true)}>
      {t('Remove access')}
    </button>}
    {manageMoves && <label className="flex w-full items-center gap-3">
      <input type="checkbox" checked={acceptsContainers(grant)} disabled={change.isPending}
        onChange={() => change.mutate(changeContainerGrant(grant))} />
      {t('Allow Docker app moves from {name}', { name: grant.peerDisplayName })}
    </label>}
    {change.error && <p className="text-amber">{change.error.message}</p>}
    {edit && confirm && <ConfirmDialog title={t('Remove access for {name}?', { name: grant.peerDisplayName })}
      body={t('This cancels reserved work on {server} and may interrupt running tasks. The servers stay connected.', { server: activeServer.name })}
      confirm={t('Remove access')} onClose={() => setConfirm(false)} onConfirm={() => change.mutateAsync(revokeInput(grant))} />}
  </div>;
}
