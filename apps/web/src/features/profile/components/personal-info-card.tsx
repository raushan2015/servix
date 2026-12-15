// Author: RAUSHAN KUMAR CHAUDHARY
import type { MeUser } from '@servix/types';
import { LANGUAGES, timezoneLabel } from '../profile-format';
import { EditButton, InfoRows, ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

export function PersonalInfoCard({ user, onEdit, className }: { user: MeUser; onEdit: () => void; className?: string }) {
  return (
    <ProfileCard title={t('Personal Information')} action={<EditButton onClick={onEdit} />} className={className}>
      <InfoRows
        labelWidth="10rem"
        rows={[
          ['Full Name', user.name],
          ['Email Address', user.email],
          ['Phone Number', user.phone],
          ['Location', user.location],
          ['Timezone', user.timezone && timezoneLabel(user.timezone)],
          ['Language', user.language && (LANGUAGES[user.language] ?? user.language)],
          ['Title', user.title],
          ['Bio', user.bio && <span key="bio" className="line-clamp-3 block whitespace-pre-line">{user.bio}</span>],
        ]}
      />
    </ProfileCard>
  );
}
