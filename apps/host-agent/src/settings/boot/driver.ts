// Author: RAUSHAN KUMAR CHAUDHARY
import type { Bootloader, BootloaderConfig } from '@servix/types';
import { bad } from '../../http.js';

/** What the Boot & Kernel page can do with one bootloader. */
export interface BootloaderDriver {
  kind: Bootloader;
  config(): Promise<BootloaderConfig>;
  /** Default entry and/or menu timeout (seconds). */
  save(input: { defaultId?: string; timeout?: number }): Promise<void>;
  /** Replace the whole config file (Edit Configuration). */
  writeContent(text: string): Promise<void>;
  /** Restore the file as it was before Servix first changed it. */
  reset(): Promise<void>;
  /** Regenerate the boot menu (update-grub…); returns the tool's output. */
  update(): Promise<string>;
  /** Kernel parameters for every kernel (kernel = null) or one kernel. */
  setParams(params: string, kernel: string | null): Promise<void>;
  /** Boot this entry on the next boot only. */
  bootOnce(entryId: string): Promise<void>;
}

/** Suffix for the one-time copy kept before Servix first edits a bootloader file. */
export const BACKUP_SUFFIX = '.servix-orig';

/** Kernel parameters must stay one line of printable text (no shell or config syntax). */
export function checkParams(params: string): string {
  const p = params.trim().replace(/\s+/g, ' ');
  if (p.length > 2000 || /[\n\r"'`$\\;|&<>]/.test(p)) throw bad('INVALID_PARAMS', 'Kernel parameters may not contain quotes, $, `, \\, ;, |, &, < or >');
  return p;
}
