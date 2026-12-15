// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh lg:h-dvh lg:overflow-hidden">{children}</div>;
}
