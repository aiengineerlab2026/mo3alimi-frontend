'use client';

import { useMemo } from 'react';
import { tokenize } from './lesson-text';

/** Shows the full spoken text and marks the word that matches the current speech offset. */
export function KaraokeText({ text, chars }: { text: string; chars: number }) {
  const tokens = useMemo(() => tokenize(text), [text]);
  const active = tokens.findLastIndex((tk) => !tk.space && tk.start <= chars);
  return (
    <p className="text-[15px] leading-7 whitespace-pre-wrap" dir="auto">
      {tokens.map((tk, i) =>
        i === active ? (
          <mark key={tk.start} className="rounded bg-brand-soft px-0.5 text-brand-strong">
            {tk.text}
          </mark>
        ) : tk.space && tk.text.includes('\n\n') ? (
          <span key={tk.start} className="block h-2" aria-hidden="true" />
        ) : (
          <span key={tk.start}>{tk.text}</span>
        ),
      )}
    </p>
  );
}
