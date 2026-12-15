// Author: RAUSHAN KUMAR CHAUDHARY
import type { Me } from '@servix/types';
import { redirect } from 'next/navigation';
import { serverApiOptional } from '@/lib/server-api';

/** Home: the server dashboard for the organization that owns this server; anyone else has only their own profile and settings. */
export default async function Home() {
  const me = await serverApiOptional<Me>('/me');
  redirect(me?.permissions.includes('server:read') ? '/server' : '/profile');
}
