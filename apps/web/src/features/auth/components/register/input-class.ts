// Author: RAUSHAN KUMAR CHAUDHARY
/** Light-card input style (Register page). */
export function inputCls(bad: boolean, compact = false) {
  return (
    `w-full rounded-[0.3rem] border bg-[#dfe4ec] px-[0.7rem] text-[0.88rem] text-[#111c2d] outline-none placeholder:text-[#6b7688] focus:border-[#2f6fe8] focus:bg-white ` +
    (compact ? 'h-[2.15rem] ' : 'h-[2.35rem] ') +
    (bad ? 'border-[#d9304a]' : 'border-[#c3cad6]')
  );
}
