// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatAttachment } from '@servix/types';

/** Validates and extracts stored attachments from a ChatMessage.attachments JSON column. */
export function attachmentsOf(value: unknown): ChatAttachment[] {
  if (!Array.isArray(value)) return [];
  return (value as ChatAttachment[]).filter(
    (a) =>
      a &&
      typeof a === 'object' &&
      typeof a.id === 'string' &&
      typeof a.name === 'string' &&
      typeof a.relPath === 'string' &&
      typeof a.mimeType === 'string' &&
      typeof a.size === 'number',
  );
}

/** Human-readable size for prompt context so agents know what files they are reading. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
