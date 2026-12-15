// Author: RAUSHAN KUMAR CHAUDHARY
/** `useFeedback().run`, handed to the cards so every action reports in the page's one feedback bar. */
export type Report = <T>(p: Promise<T>, done?: string | ((r: T) => string)) => Promise<T | undefined>;
