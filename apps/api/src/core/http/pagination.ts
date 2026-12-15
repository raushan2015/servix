// Author: RAUSHAN KUMAR CHAUDHARY
import type { Page } from '@servix/types';

/**
 * Cursor pagination over UUIDv7 ids (time-ordered). Query with
 * `take: limit + 1` and `cursorArgs(cursor)`, then wrap with `toPage`.
 */
export function cursorArgs(cursor: string | undefined) {
  return cursor ? { cursor: { id: cursor }, skip: 1 } : {};
}

export function toPage<T extends { id: string }>(rows: T[], limit: number): Page<T> {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return { data, nextCursor: hasMore ? (data.at(-1)?.id ?? null) : null };
}
