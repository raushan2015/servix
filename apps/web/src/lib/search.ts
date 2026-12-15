// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Whether `text` holds what was typed, in any letter case. Spaces in a name
 * are not the user's to know: "nara router" finds NaraRouter, "lmstudio" finds LM Studio.
 */
export function found(text: string, typed: string): boolean {
  const q = typed.trim().toLowerCase();
  if (!q) return true;
  const t = text.toLowerCase();
  return t.includes(q) || t.replace(/\s+/g, '').includes(q.replace(/\s+/g, ''));
}
