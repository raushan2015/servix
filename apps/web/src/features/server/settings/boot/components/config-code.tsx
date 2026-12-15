// Author: RAUSHAN KUMAR CHAUDHARY
/** One config line with shell-ish colouring: comments dim amber, quoted strings red. */
function Line({ text }: { text: string }) {
  if (/^\s*#/.test(text)) return <span className="text-[#9a8a5a]">{text}</span>;
  const parts = text.split(/("[^"]*"|'[^']*')/);
  return (
    <>
      {parts.map((p, i) =>
        /^["']/.test(p) ? (
          <span key={i} className="text-[#ff5d6c]">
            {p}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

/** Read-only configuration file with line numbers (GRUB Configuration panel). */
export function ConfigCode({ text, empty }: { text: string; empty: string }) {
  const lines = text.replace(/\n$/, '').split('\n');
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-auto rounded-[0.4rem] border border-line-strong bg-[#030c19] py-[0.4rem] font-mono text-[0.72rem] leading-[1.02rem]">
      {!text ? (
        <p className="px-[0.8rem] text-ink-2">{empty}</p>
      ) : (
        <table className="border-collapse">
          <tbody>
            {lines.map((l, i) => (
              <tr key={i}>
                <td className="w-[2.6rem] border-r border-line-soft pr-[0.8rem] text-right align-top text-ink-2 select-none">{i + 1}</td>
                <td className="pl-[0.8rem] whitespace-pre text-ink">
                  <Line text={l} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
