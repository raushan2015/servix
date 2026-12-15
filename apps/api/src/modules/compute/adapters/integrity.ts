// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';

export function sha256(data: string | Uint8Array) {
  return createHash('sha256').update(data).digest('hex');
}

/** Independent of object insertion order, including after JSON storage. */
export function digestJson(value: unknown) {
  return sha256(
    JSON.stringify(value, (_, item: unknown) => {
      if (typeof item === 'number' && !Number.isFinite(item))
        throw new Error('Non-finite JSON number');
      if (['undefined', 'function', 'symbol'].includes(typeof item))
        throw new Error('Expected JSON data');
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        return Object.fromEntries(
          Object.entries(item)
            .filter(([, v]) => v !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        );
      }
      return item;
    }),
  );
}
