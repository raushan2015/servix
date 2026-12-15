// Author: RAUSHAN KUMAR CHAUDHARY
import { useState } from 'react';

// Polls may refresh telemetry without changing the editable policy revision.
export function usePolicyField<T>(key: string, initial: T): [T, (value: T) => void] {
  const [draft, setDraft] = useState<{ key: string; value: T }>();
  return [draft?.key === key ? draft.value : initial, value => setDraft({ key, value })];
}
