// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import { AccountStatusCard } from '../account-status-card';
import { PersonalInfoCard } from '../personal-info-card';
import { ProfessionalInfoCard } from '../professional-info-card';
import { ProfilePictureCard } from '../profile-picture-card';
import { QuickActionsCard, type ProfileQuickAction } from '../quick-actions-card';
import type { EditSection } from '../edit-profile-dialog';

/** Profile tab — two columns; card heights keep the mockup's proportions so the page never scrolls. */
export function ProfileTabPanel({
  me,
  now,
  onEdit,
  onChangePhoto,
  onRemovePhoto,
  photoBusy,
  photoError,
  onQuickAction,
  exporting,
}: {
  me: Me;
  now: number;
  onEdit: (s: EditSection) => void;
  onChangePhoto: () => void;
  onRemovePhoto: () => void;
  photoBusy: boolean;
  photoError?: string;
  onQuickAction: (a: ProfileQuickAction) => void;
  exporting: boolean;
}) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,0.957fr)_minmax(0,1fr)] gap-[0.95rem]">
      <div className="flex min-h-0 flex-col gap-[0.95rem]">
        <PersonalInfoCard user={me.user} onEdit={() => onEdit('personal')} className="flex-[321]" />
        <ProfessionalInfoCard user={me.user} onEdit={() => onEdit('professional')} className="flex-[239]" />
      </div>
      <div className="flex min-h-0 flex-col gap-[0.95rem]">
        <ProfilePictureCard user={me.user} onChange={onChangePhoto} onRemove={onRemovePhoto} busy={photoBusy} error={photoError} className="flex-[153]" />
        <AccountStatusCard me={me} now={now} className="flex-[222]" />
        <QuickActionsCard onAction={onQuickAction} exporting={exporting} className="flex-[170]" />
      </div>
    </div>
  );
}
