// Author: RAUSHAN KUMAR CHAUDHARY
/** First letter of the account in a circle (the mockups' avatar). */
export function UserAvatar({ name, size = 'sm' }: { name: string; size?: 'sm' | 'lg' }) {
  return <span className={`flex shrink-0 items-center justify-center rounded-full bg-[#dfe7f3] font-semibold text-[#1a2b45] uppercase ${size === 'lg' ? 'h-[3.1rem] w-[3.1rem] text-[1.3rem]' : 'h-[1.55rem] w-[1.55rem] text-[0.7rem]'}`}>{name.slice(0, 1)}</span>;
}
