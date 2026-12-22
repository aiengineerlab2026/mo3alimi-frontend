import type { ComponentPropsWithoutRef, ElementType } from 'react';
import ReactMarkdown, { defaultUrlTransform, type ExtraProps } from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';

const SAFE_URL = /^(https?:|mailto:)/i;
const BLOCKS = ['p', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote'] as const;
const READING = 'rounded-md bg-brand-soft text-brand-strong transition-colors';

/**
 * Renders AI- or teacher-authored Markdown. No raw HTML (no rehype-raw), sanitized output,
 * only http(s)/mailto links, no images from arbitrary origins.
 * `reading` (0–1 share of the narration spoken) highlights the block being read, so the formatting stays while listening.
 */
export function Markdown({ children, reading }: { children: string; reading?: number }) {
  // ponytail: proportional mapping, since narration is reworded/voweled and never matches the text word for word.
  const at = reading == null ? null : Math.round(Math.min(1, Math.max(0, reading)) * children.length);
  const block = (Tag: ElementType) =>
    function Block({ node, className, ...rest }: ComponentPropsWithoutRef<'p'> & ExtraProps) {
      const s = node?.position?.start.offset;
      const e = node?.position?.end.offset;
      const on = at != null && s != null && e != null && s <= at && at <= e;
      return <Tag {...rest} className={on ? `${className ?? ''} ${READING}` : className} aria-current={on ? 'true' : undefined} />;
    };
  return (
    <div className="m3-prose m3-md max-w-full min-w-0 overflow-x-hidden text-[15px] break-words">
      <ReactMarkdown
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
