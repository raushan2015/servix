// Author: RAUSHAN KUMAR CHAUDHARY
import type { ServiceDetail } from '@servix/types';
import { t } from '@/lib/i18n';

/** Non-secret runtime settings reported by the API. */
export function InspectorConfig({ s }: { s: ServiceDetail }) {
  return (
    <dl className="rounded-[0.45rem] border border-line bg-panel-2/50 px-[0.55rem] py-[0.35rem]">
      {s.config.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] py-[0.2rem] text-[0.72rem]">
          <dt className="text-ink-2">{k}</dt>
          <dd className="truncate font-mono text-[0.68rem] text-ink" title={v}>
            {v}
          </dd>
        </div>
      ))}
      <p className="mt-[0.3rem] border-t border-line pt-[0.35rem] text-[0.64rem] text-muted">{t('Secrets are never shown here.')}</p>
    </dl>
  );
}
