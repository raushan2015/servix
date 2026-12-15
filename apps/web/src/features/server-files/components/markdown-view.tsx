// Author: RAUSHAN KUMAR CHAUDHARY
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Rendered Markdown (no raw HTML — react-markdown escapes it). */
export function MarkdownView({ text, className }: { text: string; className?: string }) {
  return (
    <div className={`text-[0.8rem] leading-[1.35rem] text-ink [&_a]:text-link [&_code]:rounded-[0.2rem] [&_code]:bg-white/10 [&_code]:px-[0.25rem] [&_h1]:text-[1.35rem] [&_h1]:font-bold [&_h1]:text-white [&_h2]:mt-[0.8rem] [&_h2]:text-[1rem] [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mt-[0.6rem] [&_h3]:font-semibold [&_h3]:text-white [&_li]:ml-[1.1rem] [&_ol]:list-decimal [&_p]:my-[0.4rem] [&_pre]:my-[0.4rem] [&_pre]:overflow-x-auto [&_pre]:rounded-[0.35rem] [&_pre]:bg-[#020b18] [&_pre]:p-[0.5rem] [&_table]:my-[0.4rem] [&_td]:border [&_td]:border-line [&_td]:px-[0.4rem] [&_th]:border [&_th]:border-line [&_th]:px-[0.4rem] [&_ul]:list-disc ${className ?? ''}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
    </div>
  );
}
