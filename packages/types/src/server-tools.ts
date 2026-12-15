// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Server Tools: the host programs Servix's pages work with. */
import type { PackageManagerKey } from './runtime.js';

export type ServerToolGroup = 'Storage' | 'File sharing' | 'Network' | 'Security' | 'Backup' | 'Virtual machines' | 'Containers' | 'System';

export interface ServerTool {
  key: string;
  name: string;
  /** One line: what the tool does for this panel. */
  description: string;
  group: ServerToolGroup;
  /** Page or window of the panel that needs it. */
  usedBy: string;
  installed: boolean;
  /** Packages that would be installed on this server; empty when it comes from the tool's own installer. */
  packages: string[];
  /** False when this server's package manager does not carry the tool. */
  available: boolean;
}

export interface ServerToolsOverview {
  /** Null when no supported package manager was found: nothing can be installed from here. */
  packageManager: PackageManagerKey | null;
  tools: ServerTool[];
}
