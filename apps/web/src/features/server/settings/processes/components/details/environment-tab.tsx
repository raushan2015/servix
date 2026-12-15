// Author: RAUSHAN KUMAR CHAUDHARY
import type { ProcessEnvVar } from '@servix/types';
import { t } from '@/lib/i18n';

export function EnvironmentTab({ vars, loading, error }: { vars?: ProcessEnvVar[]; loading: boolean; error?: string }) {
  if (loading) return <p className="text-[0.78rem] text-ink-2">{t('Reading environment…')}</p>;
  if (error) return <p className="text-[0.78rem] text-ink-2">{error}</p>;
  if (!vars?.length) return <p className="text-[0.78rem] text-ink-2">{t('No environment variables.')}</p>;
  return (
    <dl className="text-[0.74rem]">
      {vars.map((v) => (
        <div key={v.key} className="grid grid-cols-[9rem_minmax(0,1fr)] border-b border-line-soft py-[0.2rem]">
          <dt className="truncate font-mono text-brand-2" title={v.key}>
            {v.key}
          </dt>
          <dd className={`truncate font-mono ${v.masked ? 'text-ink-2' : 'text-ink'}`} title={v.masked ? t('Hidden: looks like a secret') : v.value}>
            {v.value || '""'}
          </dd>
        </div>
      ))}
    </dl>
  );
}
