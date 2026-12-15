// Author: RAUSHAN KUMAR CHAUDHARY
import type { MeUser } from '@servix/types';
import { ImagePlus, Trash2 } from 'lucide-react';
import { ProfileAvatar } from './profile-avatar';
import { ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

export function ProfilePictureCard({
  user,
  onChange,
  onRemove,
  busy,
  error,
  className,
}: {
  user: MeUser;
  onChange: () => void;
  onRemove: () => void;
  busy: boolean;
  error?: string;
  className?: string;
}) {
  return (
    <ProfileCard title={t('Profile Picture')} className={className}>
      <div className="flex flex-1 items-center gap-[1.9rem] pl-[0.6rem]">
        <ProfileAvatar user={user} className="h-[5.6rem] w-[5.6rem] shrink-0 text-[1.6rem]" />
        <div>
          <div className="flex gap-[0.9rem]">
            <button
              type="button"
              onClick={onChange}
              disabled={busy}
              className="flex h-[2.15rem] items-center gap-[0.45rem] rounded-[0.35rem] border border-brand bg-brand-deep px-[0.8rem] text-[0.85rem] text-white hover:bg-brand disabled:opacity-60"
            >
              <ImagePlus className="h-[0.95rem] w-[0.95rem]" /> {busy ? t('Uploading…') : t('Change Photo')}
            </button>
            <button
              type="button"
              onClick={onRemove}
              disabled={busy || !user.image}
              className="flex h-[2.15rem] items-center gap-[0.45rem] rounded-[0.35rem] border border-red/60 px-[0.8rem] text-[0.85rem] text-red hover:bg-red/10 disabled:opacity-50"
            >
              <Trash2 className="h-[0.9rem] w-[0.9rem]" /> {t('Remove')}
            </button>
          </div>
          {error ? (
            <p role="alert" className="mt-[0.7rem] text-[0.78rem] text-red">
              {error}
            </p>
          ) : (
            <p className="mt-[0.75rem] text-[0.78rem] leading-[1.2rem] text-ink-2">
              {t('Recommended: 400 × 400 px (JPG, PNG)')}
              <br />
              {t('Max file size: 5 MB')}
            </p>
          )}
        </div>
      </div>
    </ProfileCard>
  );
}
