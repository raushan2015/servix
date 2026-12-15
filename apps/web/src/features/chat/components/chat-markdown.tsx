// Author: RAUSHAN KUMAR CHAUDHARY
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

const components: Components = {
  a: ({ node: _node, children, ...props }) => (
    <a {...props} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
};

/** The assistant's Markdown answer (no raw HTML — react-markdown escapes it). */
export function ChatMarkdown({ text }: { text: string }) {
  return (
    <div className="text-[0.86rem] leading-[1.35rem] text-ink [&_a]:text-link [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-brand/60 [&_blockquote]:pl-[0.7rem] [&_blockquote]:text-ink-2 [&_code]:rounded-[0.2rem] [&_code]:bg-white/10 [&_code]:px-[0.25rem] [&_code]:text-[0.8rem] [&_h1]:mt-[0.5rem] [&_h1]:text-[1.05rem] [&_h1]:font-semibold [&_h1]:text-white [&_h2]:mt-[0.6rem] [&_h2]:text-[0.98rem] [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mt-[0.5rem] [&_h3]:text-[0.9rem] [&_h3]:font-semibold [&_h3]:text-white [&_hr]:my-[0.6rem] [&_hr]:border-line [&_li]:ml-[1.15rem] [&_li]:my-[0.15rem] [&_ol]:list-decimal [&_p]:my-[0.45rem] [&_pre]:my-[0.45rem] [&_pre]:overflow-x-auto [&_pre]:rounded-[0.35rem] [&_pre]:bg-[#020b18] [&_pre]:p-[0.55rem] [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_table]:my-[0.5rem] [&_table]:w-full [&_table]:text-[0.8rem] [&_td]:border [&_td]:border-line [&_td]:px-[0.5rem] [&_td]:py-[0.2rem] [&_th]:border [&_th]:border-line [&_th]:bg-white/5 [&_th]:px-[0.5rem] [&_th]:py-[0.2rem] [&_th]:text-left [&_ul]:list-disc [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
