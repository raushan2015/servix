// Author: RAUSHAN KUMAR CHAUDHARY
import type { MeUser } from '@servix/types';
import { Avatar } from '@/components/shell/avatar';

/** Profile photo, or initials — sized by the caller. */
export function ProfileAvatar({ user, className }: { user: Pick<MeUser, 'name' | 'email' | 'image' | 'title'>; className?: string }) {
  return <Avatar user={{ ...user, role: '' }} className={className} />;
}
