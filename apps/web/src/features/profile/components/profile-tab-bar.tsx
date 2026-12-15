// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { PROFILE_TABS, type ProfileTab } from '../profile-tabs';
import { t } from '@/lib/i18n';

/** Profile / Security / … / Activity — a row of separate pill buttons (mockup). */
export function ProfileTabBar({ active, onChange }: { active: ProfileTab; onChange: (tab: ProfileTab) => void }) {
  return (
    <div role="tablist" aria-label={t('Profile sections')} className="flex flex-wrap shrink-0 gap-[0.5rem]">
      {PROFILE_TABS.map(({ id, label, icon: Icon }) => {
        const on = id === active;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={on}
            aria-controls="profile-panel"
            onClick={() => onChange(id)}
            className={
              'flex h-[2.65rem] items-center gap-[0.6rem] rounded-[0.4rem] border px-[1.2rem] text-[0.88rem] transition ' +
              (on ? 'border-brand bg-brand-deep text-white shadow-[0_0_1rem_rgba(30,107,255,0.35)]' : 'border-line bg-panel text-ink hover:border-line-strong hover:bg-panel-3')
            }
          >
            <Icon className="h-[1rem] w-[1rem]" strokeWidth={1.8} /> {label}
          </button>
        );
      })}
    </div>
  );
}
