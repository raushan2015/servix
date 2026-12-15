// Author: RAUSHAN KUMAR CHAUDHARY
import 'server-only';
import type { Me } from '@servix/types';
import { notFound } from 'next/navigation';
import { serverApi } from './server-api';

/** A part of My Server (docker, vms, files, storage, smb, settings) opens only for a person who was given it; the API refuses the rest all the same. */
export async function requireArea(area: string): Promise<void> {
  const me = await serverApi<Me>('/me');
  if (!me.areas.includes(area)) notFound();
}
