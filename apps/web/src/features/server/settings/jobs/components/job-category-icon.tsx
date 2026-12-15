// Author: RAUSHAN KUMAR CHAUDHARY
import type { JobCategory } from '@servix/types';
import { CATEGORY } from '../jobs-format';

export function JobCategoryIcon({ category, className = 'h-[1rem] w-[1rem]' }: { category: JobCategory; className?: string }) {
  const { icon: Icon, color } = CATEGORY[category];
  return <Icon className={`${className} ${color} shrink-0`} strokeWidth={2} fill="currentColor" fillOpacity={0.2} />;
}
