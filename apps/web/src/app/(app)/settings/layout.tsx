// Author: RAUSHAN KUMAR CHAUDHARY
import type { ReactNode } from 'react';

/**
 * Panel Settings layout. Route-level pages enforce their own permissions so
 * `/settings/automation` can be reached with `automation:read` while panel-wide
 * settings pages remain guarded by `settings:manage`.
 */
export default function PanelSettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
