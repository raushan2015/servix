// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatStep } from '@servix/types';

/** The commands of an answer as they are kept on the message (ChatMessage.steps). */
export function stepsOf(value: unknown): ChatStep[] {
  return Array.isArray(value) ? (value as ChatStep[]).filter((s) => s && typeof s === 'object' && typeof s.command === 'string' && typeof s.id === 'string') : [];
}

/** What is kept of a command's output: its end, where the result and the errors are. */
export const OUTPUT_KEPT = 6_000;
export const clipEnd = (text: string, max: number) => (text.length > max ? `…${text.slice(-max)}` : text);
