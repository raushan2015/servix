// Author: RAUSHAN KUMAR CHAUDHARY
export interface Page<T> {
  data: T[];
  nextCursor: string | null;
}

export interface Ref {
  id: string;
  name: string;
}
