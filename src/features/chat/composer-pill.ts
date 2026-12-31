/** "One-line pill" chat input: + · text · mic · send inside one rounded line (56px while the text fits one line). */
export const COMPOSER_PILL =
  'flex min-h-14 items-end gap-2 rounded-[28px] border border-line-soft bg-panel p-2 shadow-[0_10px_24px_-16px_rgba(20,26,38,.35)] transition-shadow focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/12';
/** The placeholder stays on one line, cut with … (Chrome needs truncate on both the empty textarea and its ::placeholder); typed text wraps and grows the pill up to 160px. */
export const COMPOSER_TEXT =
  'max-h-40 min-h-10 min-w-0 flex-1 resize-none overflow-y-auto rounded-none border-0 bg-transparent px-1 py-[9px] text-[14.5px] leading-[22px] shadow-none outline-none placeholder-shown:truncate placeholder:truncate placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent';
const ROUND = 'flex flex-none items-center justify-center rounded-full focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50';
export const COMPOSER_PLUS = `${ROUND} size-[38px] mb-px bg-field text-ink-muted hover:bg-line-soft hover:text-ink`;
export const COMPOSER_MIC = `${ROUND} size-[34px] mb-[3px] text-ink-muted hover:bg-line-soft hover:text-ink`;
export const COMPOSER_SEND = 'size-10 flex-none rounded-full disabled:opacity-40';
