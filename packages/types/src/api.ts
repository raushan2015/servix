// Author: RAUSHAN KUMAR CHAUDHARY
import type { ActorType } from './domain.js';

/** One line of the server's activity: who did what, when. */
export interface ActivityItem {
  id: string;
  actorType: ActorType;
  actorName: string;
  message: string;
  createdAt: string;
}
