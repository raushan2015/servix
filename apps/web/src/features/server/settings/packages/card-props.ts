// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask, PackagesOverview } from '@servix/types';

/** What every Packages card gets from the page: data, rights, the feedback bar and the task log. */
export interface CardProps {
  data: PackagesOverview;
  canManage: boolean;
  /** `useFeedback().run`: await an action and report how it went. */
  report: <T>(p: Promise<T>, done?: string | ((r: T) => string)) => Promise<T | undefined>;
  /** Show a background task's live log. */
  onTask: (t: HostTask) => void;
}
