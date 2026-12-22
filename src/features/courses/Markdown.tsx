import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import rehypeSanitize from 'rehype-sanitize';

const SAFE_URL = /^(https?:|mailto:)/i;

/**
 * Renders AI- or teacher-authored Markdown. No raw HTML (no rehype-raw), sanitized output,
 * only http(s)/mailto links, no images from arbitrary origins.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="m3-prose m3-md max-w-full min-w-0 overflow-x-hidden text-[15px] break-words">
      <ReactMarkdown
        rehypePlugins={[rehypeSanitize]}
        disallowedElements={['img']}
        urlTransform={(url) => (SAFE_URL.test(url) ? defaultUrlTransform(url) : '')}
        components={{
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
