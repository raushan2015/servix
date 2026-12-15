// Author: RAUSHAN KUMAR CHAUDHARY
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { VmConsoleWindow } from '@/features/server-vms/vm-console-window';

export const metadata: Metadata = { title: 'VM Console' };

/** A VM console in a browser tab of its own (every Console button on Virtual Machines opens it). */
export default function VmConsolePage() {
  return (
    <Suspense>
      <VmConsoleWindow />
    </Suspense>
  );
}
