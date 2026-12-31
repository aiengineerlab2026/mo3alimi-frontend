'use client';

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type ElementType, type ReactNode } from 'react';
import ReactMarkdown, { defaultUrlTransform, type ExtraProps } from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';
import { plainMath } from './plain-math';

const SAFE_URL = /^(https?:|mailto:)/i;
const BLOCKS = ['p', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote'] as const;
const READING = 'scroll-mt-3 rounded-md bg-brand-soft text-brand-strong transition-colors';

type MdNode = { type: string; value?: string; children?: MdNode[] };
/**
 * Tidies model-written text after parsing (block positions are kept, so readingAt still lines up):
 * - LaTeX from older lessons becomes readable maths (ŷ = b₀ + b₁x);
 * - a `**` still in the text is an unmatched marker (e.g. bold opened in one paragraph, closed after a list): dropped;
 * - a single newline inside a paragraph is a line break, so options like "A. …\nB. …" stay on their own lines.
 */
const remarkPlainMath = () => (tree: MdNode) => {
  const walk = (n: MdNode) => {
    if (!n.children) return;
    n.children = n.children.flatMap((c): MdNode[] => {
      if (c.type !== 'text' || !c.value) {
        walk(c);
        return [c];
      }
      const lines = plainMath(c.value.replace(/\*\*/g, '')).split('\n');
      return lines.flatMap((line, i) => (i ? [{ type: 'break' }, { type: 'text', value: line }] : [{ ...c, value: line }]));
    });
  };
  walk(tree);
};

/** Scrolls the highlighted block into view only when it sits outside the nearest scrollport. */
export function scrollReadingIntoView(el: Element | null) {
  if (!(el instanceof HTMLElement) || typeof el.scrollIntoView !== 'function') return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'instant' : 'smooth' });
}

/**
 * Renders AI- or teacher-authored Markdown. No raw HTML (no rehype-raw), sanitized output,
 * only http(s)/mailto links, no images from arbitrary origins.
 * `readingAt` (an offset in `children`, see readingOffset) highlights the block being read, so the formatting stays while listening.
 */
export function Markdown({ children, readingAt }: { children: string; readingAt?: number }) {
  const root = useRef<HTMLDivElement>(null);
  const at = readingAt ?? null;
  useLayoutEffect(() => {
    if (at == null) return;
    scrollReadingIntoView(root.current?.querySelector('[aria-current="true"]') ?? null);
  }, [at, children]);
  const block = (Tag: ElementType) =>
    function Block({ node, className, ...rest }: ComponentPropsWithoutRef<'p'> & ExtraProps) {
      const s = node?.position?.start.offset;
      const e = node?.position?.end.offset;
      const on = at != null && s != null && e != null && s <= at && at <= e;
      return <Tag {...rest} className={on ? `${className ?? ''} ${READING}` : className} aria-current={on ? 'true' : undefined} />;
    };
  return (
    <div ref={root} className="m3-prose m3-md max-w-full min-w-0 overflow-x-hidden text-[15px] break-words">
      <ReactMarkdown
        remarkPlugins={[remarkPlainMath]}
        rehypePlugins={[rehypeSanitize]}
        disallowedElements={['img']}
        urlTransform={(url) => (SAFE_URL.test(url) ? defaultUrlTransform(url) : '')}
        components={{
          ...(at != null && Object.fromEntries(BLOCKS.map((tag) => [tag, block(tag)]))),
          a: ({ href, children: c }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-brand underline">
              {c}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

/** Plain-text line that uses the same karaoke highlight and follow-scroll as Markdown blocks. */
export function ReadingLine({ active, className, children }: { active: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (active) scrollReadingIntoView(ref.current);
  }, [active]);
  return (
    <p ref={ref} className={className} aria-current={active ? 'true' : undefined}>
      {children}
    </p>
  );
}
