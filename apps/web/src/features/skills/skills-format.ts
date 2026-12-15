// Author: RAUSHAN KUMAR CHAUDHARY
/** "software-development" → "Software Development"; "mlops/training" → "MLOps · Training". */
export function categoryLabel(c: string): string {
  const word = (w: string) => ({ mlops: 'MLOps', ai: 'AI', mcp: 'MCP', devops: 'DevOps' })[w] ?? w.charAt(0).toUpperCase() + w.slice(1);
  return c
    .split('/')
    .map((part) => part.split('-').map(word).join(' '))
    .join(' · ');
}

export const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
