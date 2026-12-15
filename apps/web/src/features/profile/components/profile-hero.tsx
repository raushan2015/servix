// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { Me } from '@servix/types';
import { CalendarDays, Camera, Crown, Globe, MapPin, ShieldCheck } from 'lucide-react';
import { roleLabel } from '@/lib/format';
import { formatDate, shortLocation, timezoneLabel } from '../profile-format';
import { ProfileAvatar } from './profile-avatar';
import { t } from '@/lib/i18n';

/** Top card: photo, name, badges, organization, location/timezone/member since, and the quote. */
export function ProfileHero({ me, onChangePhoto }: { me: Me; onChangePhoto: () => void }) {
  const { user, organization } = me;
  const meta = 'flex items-center gap-[0.6rem] text-[0.85rem] text-ink-2';
  const icon = 'h-[1rem] w-[1rem] text-ink-2';
  return (
    <section className="flex h-[12.6rem] shrink-0 items-center rounded-card border border-line bg-[linear-gradient(100deg,#0a1a30_0%,#061628_60%,#081a30_100%)] pr-[1.6rem] pl-[1.45rem]">
      <div className="relative h-[8.75rem] w-[8.75rem] shrink-0">
        <ProfileAvatar user={user} className="h-full w-full text-[2.4rem]" />
        <button
          type="button"
          onClick={onChangePhoto}
          aria-label={t('Change photo')}
          className="absolute right-[0.1rem] bottom-[0.1rem] flex h-[2.15rem] w-[2.15rem] items-center justify-center rounded-full border-2 border-[#061628] bg-brand-deep text-white hover:bg-brand"
        >
          <Camera className="h-[1rem] w-[1rem]" />
        </button>
      </div>

      <div className="ml-[1.4rem] min-w-0 flex-1">
        <h2 className="text-[1.75rem] leading-[2.1rem] font-bold text-white">{user.name}</h2>
        <p className="mt-[0.35rem] text-[0.95rem] text-ink-2">{user.email}</p>
        <div className="mt-[0.55rem] flex items-center gap-[0.9rem]">
          <span className="inline-flex h-[1.95rem] items-center gap-[0.55rem] rounded-full border border-[#3a3a8a] bg-[#1c1f5a]/70 px-[1rem] text-[0.88rem] text-[#c8c4ff]">
            <Crown className="h-[0.95rem] w-[0.95rem] fill-amber text-amber" /> {roleLabel(me.role)}
          </span>
          <span className="inline-flex h-[1.95rem] items-center gap-[0.5rem] rounded-full border border-green/25 bg-green/10 px-[1.05rem] text-[0.88rem] text-green">
            <span className="h-[0.6rem] w-[0.6rem] rounded-full bg-green" /> {t('Active')}
          </span>
        </div>
        <p className={`mt-[0.8rem] ${meta}`}>
          <ShieldCheck className={icon} /> {[organization.name, organization.tagline].filter(Boolean).join(' ')}
        </p>
        <div className="mt-[0.75rem] flex items-center gap-[1.6rem]">
          {user.location && (
            <span className={meta}>
              <MapPin className={icon} /> {shortLocation(user.location)}
            </span>
          )}
          {user.timezone && (
            <span className={meta}>
              <Globe className={icon} /> {timezoneLabel(user.timezone)}
            </span>
          )}
          <span className={meta}>
            <CalendarDays className={icon} /> {t('Member since')} {formatDate(user.createdAt, user.preferences.dateFormat, user.timezone)}
          </span>
        </div>
      </div>

      <div className="flex h-[6.4rem] w-[20.5rem] max-lg:max-w-full shrink-0 flex-col items-center justify-center border-l border-line-strong pl-[1.2rem] text-center">
        <p className="relative text-[1.2rem] leading-[1.75rem] font-light tracking-[0.01em] text-ink">
          <span className="absolute top-[-0.35rem] left-[-1.7rem] font-serif text-[1.6rem] text-muted">“</span>
          {t('Better Software')}
          <br />
          <span className="ml-[2.4rem]">{t('Brighter Tomorrow.')}</span>
          <span className="absolute right-[-1.6rem] bottom-[-0.9rem] font-serif text-[1.6rem] text-muted">”</span>
        </p>
        <span className="mt-[0.7rem] h-px w-[1.3rem] bg-muted/60" />
        <p className="mt-[0.7rem] text-[0.9rem] text-ink-2">{t('Your Server, Your Control')}</p>
      </div>
    </section>
  );
}
