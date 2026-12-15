// Author: RAUSHAN KUMAR CHAUDHARY
import { ApiError } from '@/lib/api';
import { SectionCard } from './section-card';
import { t } from '@/lib/i18n';

/** Shown in place of a card of install-wide settings when they cannot be read: to everyone but the server's owner. */
export function ServerOwnerNote({ title, error }: { title: string; error: unknown }) {
  const refused = error instanceof ApiError && error.status === 403;
  return (
    <SectionCard title={title} className="max-w-[48rem]">
      <p className="text-[0.84rem] text-ink-2">
        {refused ? t('This is a setting of the whole server. Only the owner of the workspace that owns this server can see and change it.') : t('Could not be loaded{v1}.', { v1: error instanceof Error ? `: ${error.message}` : '' })}
      </p>
    </SectionCard>
  );
}
