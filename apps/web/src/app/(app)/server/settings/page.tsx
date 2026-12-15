// Author: RAUSHAN KUMAR CHAUDHARY
import { redirect } from 'next/navigation';

/** My Server › Settings opens on its first built section. */
export default function ServerSettingsPage() {
  redirect('/server/settings/system');
}
