// Author: RAUSHAN KUMAR CHAUDHARY
import Link from 'next/link';
import { t } from '@/lib/i18n';
import { useUpdateComputePolicy } from '../api/actions/use-update-policy';
import { useComputePeerGrants, useComputePolicy } from '../api/queries';
import { PeerAccess } from './peer-access';
import { usePolicyField } from '../use-policy-field';
import { acceptsContainers, containerAccess, currentLevel, levelNames, levels, limitSummary, limits, type Level } from './model';
import { choice, heading, panel, primary } from './styles';
import { useComputeAccess } from './use-compute-access';

export function SharingLimits() {
  const { allowed, me } = useComputeAccess();
  const read = allowed('compute:policy:read');
  const query = useComputePolicy(read);
  const grants = useComputePeerGrants(read);
  const save = useUpdateComputePolicy();
  const [draft, select] = usePolicyField<Level | undefined>(String(query.data?.policy.policyRevision), undefined);
  if (!read || query.isError || !query.data) return <p>{!read ? t('Only an administrator can change sharing limits.') : query.isPending ? t('Loading…') : t('Sharing limits are unavailable.')}</p>;
  const { policy, capacity } = query.data;
  const current = currentLevel(policy, capacity);
  const level = draft ?? current;
  const { valid, note, rows, reserve } = limitSummary(t, policy, capacity, level);
  const edit = allowed('compute:policy:manage');
  const manageMoves = edit && !!me?.permissions.includes('server:manage') && allowed('compute:migrations:manage');
  const peers = grants.data?.filter(g => g.enabled && !g.revokedAt);
  return <div className="grid items-start gap-5 md:grid-cols-[3fr_2fr]">
    <section className={panel}>
      <h2 className={heading}>{t('How much to share')}</h2>
      <p>{t('Choose a limit for work from other servers. Sharing must also be on.')}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {levels.map(id => <button key={id} className={choice(id === level)} aria-pressed={id === level}
          disabled={!edit || save.isPending} onClick={() => select(id)}>{levelNames(t)[id]}</button>)}
      </div>
      {!level && <p>{t('Custom limits')}</p>}
      <p>{note}</p>
      <dl className="divide-y divide-line-strong">{rows.map(([name, value]) =>
        <div key={name} className="flex flex-wrap justify-between gap-2 py-3"><dt>{name}</dt><dd className="font-semibold text-ink">{value}</dd></div>)}</dl>
      {!valid && <p className="text-amber">{t('Check server health before raising limits.')}</p>}
      {edit && <button className={primary} disabled={!valid || !draft || draft === current || save.isPending}
        onClick={() => draft && save.mutate(limits(draft, capacity))}>{save.isPending ? t('Saving…') : t('Save changes')}</button>}
      {save.isSuccess && !draft && <p role="status">{save.data.enabled && !save.data.enforcementStatus.verified ? t('Saved. The server has not verified the limits yet.') : t('Saved')}</p>}
      {save.isError && <p role="alert" className="text-amber">{save.error.message}</p>}
    </section>
    <section className={panel}>
      <h2 className={heading}>{t('Keep my server safe')}</h2><p>{reserve}</p>
      {!!policy.criticalServices.length && <p>{t('Protected apps')} · {policy.criticalServices.join(', ')}</p>}
      {policy.mode === 'scheduled' && <p>{t('Sharing follows your schedule.')} · {policy.scheduleTimezone}</p>}
      {manageMoves && <div className="space-y-2">
        <label className="flex items-center gap-3 font-semibold text-ink">
          <input type="checkbox" checked={acceptsContainers(policy)} disabled={save.isPending}
            onChange={() => save.mutate(containerAccess(policy))} />
          {t('Receive Docker apps')}
        </label>
        <p className="text-sm">{t('Enables Docker for shared work. Choose which trusted servers can move apps here. Moved apps stay here when sharing stops.')}</p>
      </div>}
      <h2 className={heading}>{t('Who can use my server')}</h2>
      {grants.isError ? <p>{t('Access list unavailable')}</p> : !peers ? <p>{t('Loading…')}</p> :
        peers.length ? peers.map(g => <PeerAccess key={g.id} grant={g} edit={edit} manageMoves={manageMoves && acceptsContainers(policy)} />) : <p>{t('No servers have access yet.')}</p>}
      <Link href="/compute/policies" className="block text-brand-2">{t('Advanced settings')}</Link>
    </section>
  </div>;
}
