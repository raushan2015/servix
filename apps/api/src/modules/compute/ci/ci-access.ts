// Author: RAUSHAN KUMAR CHAUDHARY
import { currentContext } from '../../../core/context/request-context.js';
import { problem } from '../../../core/errors/problem.js';

export function requireCiOwner() {
  const ctx = currentContext();
  if (!ctx.hostOwner || ctx.role !== 'owner' || ctx.delegatedFromPeerId || ctx.readOnlyKey) {
    throw problem(403, 'CI_OWNER_REQUIRED', 'Only the local server owner can manage GitHub builds.');
  }
}
