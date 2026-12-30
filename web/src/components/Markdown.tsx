import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useLive } from "../stores/ui";

const components: Components = {
  // Line breaks in script text are kept as they are, so the <br> that Markdown adds would double them.
  p: ({ children }) => <p className="m-0 whitespace-pre-wrap [&_br]:hidden">{children}</p>,
  // Links would navigate the game's UI away from this page.
  a: ({ children }) => <span className="text-accent underline">{children}</span>,
  img: ({ src, alt }) => <img src={src} alt={alt ?? ""} className="max-h-full max-w-full rounded-lg" />,
  ul: ({ children }) => <ul className="list-disc ps-5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal ps-5">{children}</ol>,
  code: ({ children }) => <code className="rounded-sm bg-default px-1 py-0.5 font-mono text-[0.9em]">{children}</code>,
  table: ({ children }) => <table className="w-full text-start [&_td]:border-t [&_td]:border-separator [&_td]:py-1 [&_th]:text-start">{children}</table>,
};
const plugins = [remarkGfm];

/** Script text: Markdown, plus `{{key}}` for synced state. */
export function Markdown({ children, className }: { children?: string | undefined; className?: string }) {
  const text = useLive(children);
  return (
    <div className={className}>
      <ReactMarkdown remarkPlugins={plugins} components={components}>{text}</ReactMarkdown>
    </div>
  );
}
