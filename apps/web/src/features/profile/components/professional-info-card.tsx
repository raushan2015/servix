// Author: RAUSHAN KUMAR CHAUDHARY
import type { MeUser } from '@servix/types';
import { EditButton, InfoRows, ProfileCard } from './profile-card';
import { t } from '@/lib/i18n';

const link = (href: string | null) =>
  href && (
    <a href={href} target="_blank" rel="noreferrer" className="text-link hover:underline">
      {href}
    </a>
  );

export function ProfessionalInfoCard({ user, onEdit, className }: { user: MeUser; onEdit: () => void; className?: string }) {
  return (
    <ProfileCard title={t('Professional Information')} action={<EditButton onClick={onEdit} />} className={className}>
      <InfoRows
        labelWidth="10.2rem"
        rows={[
          ['Responsibilities', user.responsibilities],
          ['Skills & Interests', user.skills.join(', ')],
          ['Website', link(user.website)],
          ['LinkedIn', link(user.linkedin)],
          ['GitHub', link(user.github)],
        ]}
      />
    </ProfileCard>
  );
}
