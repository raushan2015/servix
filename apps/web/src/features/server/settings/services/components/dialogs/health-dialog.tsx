// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServicesOverview } from '@servix/types';
import { Dialog } from '@/components/form/dialog';
import { StatusDot } from '../../../components/status-dot';
import { STARTUP, STATE } from '../../services-format';
import { t } from '@/lib/i18n';

/** View All Health Checks: key services, failed services and the overall systemd state. */
export function HealthDialog({ o, onSelect, onClose }: { o: ServicesOverview; onSelect: (name: string) => void; onClose: () => void }) {
  const failed = o.services.filter((s) => s.state === 'failed');
  const bootStopped = o.services.filter((s) => s.startup === 'enabled' && s.state === 'stopped');
  const pick = (n: string) => (onSelect(n), onClose());
  const row = (name: string, left: string, state: keyof typeof STATE, extra?: string) => (
    <button key={name} type="button" onClick={() => pick(name)} className="flex w-full items-center gap-[0.6rem] rounded-[0.3rem] px-[0.4rem] py-[0.3rem] text-left text-[0.8rem] hover:bg-white/5">
      <span className="w-[8rem] truncate text-white">{left}</span>
      <span className="w-[9rem] truncate text-ink-2">{name}</span>
      <StatusDot tone={STATE[state][1]}>{STATE[state][0]}</StatusDot>
      {extra && <span className="ml-auto text-[0.72rem] text-ink-2">{extra}</span>}
    </button>
  );
  return (
    <Dialog title={t('Service Health Checks')} subtitle={t('Init system: {v1}{v2}', { v1: o.init ?? 'not detected', v2: o.systemState ? ` · systemd reports "${o.systemState}"` : '' })} width="40rem" onClose={onClose}>
      <div className="space-y-[0.9rem]">
        <section>
          <h3 className="mb-[0.3rem] text-[0.82rem] font-semibold text-white">{t('Key services')}</h3>
          {o.health.length ? o.health.map((h) => row(h.name, h.label, h.state)) : <p className="text-[0.78rem] text-ink-2">{t('None installed.')}</p>}
        </section>
        <section>
          <h3 className="mb-[0.3rem] text-[0.82rem] font-semibold text-white">{t('Failed ({length})', { length: failed.length })}</h3>
          {failed.length ? failed.map((s) => row(s.name, s.description || s.name, s.state, STARTUP[s.startup][0])) : <p className="text-[0.78rem] text-green">{t('No service has failed.')}</p>}
        </section>
        <section>
          <h3 className="mb-[0.3rem] text-[0.82rem] font-semibold text-white">{t('Enabled at boot but not running ({length})', { length: bootStopped.length })}</h3>
          {bootStopped.length ? bootStopped.map((s) => row(s.name, s.description || s.name, s.state)) : <p className="text-[0.78rem] text-green">{t('Every boot service is running.')}</p>}
        </section>
      </div>
    </Dialog>
  );
}
