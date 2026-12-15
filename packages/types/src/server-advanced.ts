// Author: RAUSHAN KUMAR CHAUDHARY
/** My Server › Settings › Advanced: kernel parameters (sysctl) of the host. */

export type KernelParamGroup = 'Memory' | 'File System' | 'Network' | 'Kernel' | 'Custom';

export interface KernelParam {
  /** sysctl name, e.g. "vm.swappiness". */
  key: string;
  label: string;
  hint: string;
  group: KernelParamGroup;
  kind: 'bool' | 'int' | 'enum' | 'text';
  /** The value the running kernel uses now; null when this kernel does not have the parameter. */
  value: string | null;
  /** Value Servix keeps across reboots (in its sysctl.d file), if it set one. */
  persisted: string | null;
  min?: number;
  max?: number;
  options?: string[];
}

export interface AdvancedOverview {
  params: KernelParam[];
  /** File that makes the changes survive a reboot. */
  configPath: string;
  /** Transparent huge pages: the active mode and the modes this kernel offers; null when unavailable. */
  thp: { value: string; options: string[] } | null;
  memory: { totalBytes: number; cachedBytes: number; swapTotalBytes: number; swapUsedBytes: number } | null;
}
