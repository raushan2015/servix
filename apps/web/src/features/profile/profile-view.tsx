// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { SquarePen } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { TechshanAccountCard } from '@/features/settings/sections/techshan-account-card';
import { PageHeader } from '@/components/page/page-header';
import { useNow } from '@/lib/use-now';
import { useExportMyData } from './api/actions/use-export-my-data';
import { useRemoveAvatar } from './api/actions/use-remove-avatar';
import { useSetAvatar } from './api/actions/use-set-avatar';
import { useMe } from './api/queries';
import { EditProfileDialog, type EditSection } from './components/edit-profile-dialog';
import { ProfileHero } from './components/profile-hero';
import { ProfileTabBar } from './components/profile-tab-bar';
import type { ProfileQuickAction } from './components/quick-actions-card';
import { ActivityTabPanel } from './components/tabs/activity-tab';
import { ApiAccessTabPanel } from './components/tabs/api-access-tab';
import { NotificationsTabPanel } from './components/tabs/notifications-tab';
import { PreferencesTabPanel } from './components/tabs/preferences-tab';
import { ProfileTabPanel } from './components/tabs/profile-tab';
import { SecurityTabPanel } from './components/tabs/security-tab';
import { SessionsTabPanel } from './components/tabs/sessions-tab';
import { isProfileTab, type ProfileTab } from './profile-tabs';
import { t } from '@/lib/i18n';

/** docs/design/mockups/User-View-Profile-page.PNG — tab kept in the URL (?tab=security). */
export function ProfileView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tabParam = params.get('tab');
  const tab: ProfileTab = isProfileTab(tabParam) ? tabParam : 'profile';
  const me = useMe();
  // Before the clock ticks on the client, use when /me was fetched (same value on server and client).
  const now = useNow()?.getTime() ?? me.dataUpdatedAt;
  const setAvatar = useSetAvatar();
  const removeAvatar = useRemoveAvatar();
  const exportData = useExportMyData();
  const [editing, setEditing] = useState<EditSection | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const openTab = (next: ProfileTab) => router.replace(next === 'profile' ? pathname : `${pathname}?tab=${next}`, { scroll: false });

  function onQuickAction(a: ProfileQuickAction) {
    if (a === 'password' || a === '2fa') openTab('security');
    else if (a === 'api') openTab('api');
    else exportData.mutate();
  }

  if (!me.data) return null;
  const data = me.data;
  const photoError = setAvatar.error?.message ?? removeAvatar.error?.message;

  return (
    <section className="lg:col-span-2 lg:col-start-2 lg:row-start-1 flex min-h-0 flex-col pt-[0.55rem]">
      <PageHeader
        title={t('User Profile')}
        subtitle={t('Manage your personal information, preferences, and security settings.')}
        actions={
          <button
            type="button"
            onClick={() => setEditing('personal')}
            className="flex h-[2.35rem] items-center gap-[0.5rem] rounded-[0.35rem] bg-brand-deep px-[1rem] text-[0.88rem] font-medium text-white shadow-[0_0_1rem_rgba(30,107,255,0.35)] hover:bg-brand"
          >
            <SquarePen className="h-[1rem] w-[1rem]" /> {t('Edit Profile')}
          </button>
        }
      />
      <div className="mt-[1.05rem]">
        <ProfileHero me={data} onChangePhoto={() => fileInput.current?.click()} />
      </div>
      <div className="mt-[1.05rem]">
        <ProfileTabBar active={tab} onChange={openTab} />
      </div>
      <div id="profile-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mt-[1.05rem] flex min-h-0 flex-1 flex-col">
        {tab === 'profile' && (
          <ProfileTabPanel
            me={data}
            now={now}
            onEdit={setEditing}
            onChangePhoto={() => fileInput.current?.click()}
            onRemovePhoto={() => removeAvatar.mutate()}
            photoBusy={setAvatar.isPending || removeAvatar.isPending}
            photoError={photoError}
            onQuickAction={onQuickAction}
            exporting={exportData.isPending}
          />
        )}
        {tab === 'security' && <SecurityTabPanel me={data} now={now} onOpen={openTab} />}
        {tab === 'preferences' && <PreferencesTabPanel me={data} now={now} />}
        {tab === 'notifications' && <NotificationsTabPanel me={data} />}
        {tab === 'api' && <ApiAccessTabPanel me={data} now={now} />}
        {tab === 'sessions' && <SessionsTabPanel me={data} now={now} />}
        {tab === 'techshan' && <TechshanAccountCard />}
        {tab === 'activity' && <ActivityTabPanel me={data} now={now} />}
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label={t('Profile photo')}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) setAvatar.mutate(file);
        }}
      />
      {editing && <EditProfileDialog user={data.user} section={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
