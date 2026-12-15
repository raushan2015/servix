// Author: RAUSHAN KUMAR CHAUDHARY
import 'server-only';
import type { Me } from '@servix/types';
import { notFound } from 'next/navigation';
import { serverApi } from './server-api';

/** A page that is not everyone's (the panel's settings, the AI pages) opens only for a person who may use it; the API refuses the rest all the same. */
export async function requirePermission(permission: string): Promise<void> {
  const me = await serverApi<Me>('/me');
  if (!me.permissions.includes(permission)) notFound();
}
