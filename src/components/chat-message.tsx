'use client';

import { Sparkles } from 'lucide-react';
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { cn } from 'cn';

/** The signed-in user's display name, for their own chat messages (set once by the role layout). */
const ChatUserContext = createContext('');
export function ChatUserProvider({ name, children }: { name: string; children: ReactNode }) {
  return <ChatUserContext.Provider value={name}>{children}</ChatUserContext.Provider>;
}

const noop = () => () => {};
/** Local time, formatted only in the browser (the server's timezone would differ and mismatch on hydration). */
function MessageTime({ at }: { at: number }) {
  const text = useSyncExternalStore(
    noop,
    () => new Intl.DateTimeFormat(document.documentElement.lang || undefined, { hour: 'numeric', minute: '2-digit' }).format(at),
    () => '',
  );
  return text ? (
    <time dateTime={new Date(at).toISOString()} className="text-[11px] text-subtle">
      {text}
    </time>
  ) : null;
}

/**
 * One chat message, "Names + times": both sides show an avatar, a name and a time. The assistant's message is a
 * white bubble beside its spark avatar; the user's is dark, on the other side, beside their initial.
 */
export function ChatMessage({ from, name, at, bubble = true, className, children }: { from: 'assistant' | 'user'; name?: string; at?: number; bubble?: boolean; className?: string; children: ReactNode }) {
  const user = useContext(ChatUserContext);
  const mine = from === 'user';
  const shown = mine ? name || user.split(/\s+/)[0] || '' : (name ?? '');
  return (
    <div className={cn('flex gap-2.5', mine && 'flex-row-reverse')}>
      {mine ? (
        <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-full bg-amber text-[13px] font-semibold text-[#141A26] uppercase">
          {(user || shown).trim().charAt(0)}
        </span>
      ) : (
        <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-[10px] bg-[#E7EEFC] text-brand dark:bg-brand/20">
          <Sparkles className="size-4" />
        </span>
      )}
      <div className={cn('flex min-w-0 flex-col gap-1', mine ? 'max-w-[76%] items-end' : 'flex-1')}>
        <span className={cn('flex items-center gap-2', mine && 'flex-row-reverse')}>
          {shown ? <strong className="text-[13px] font-semibold">{shown}</strong> : null}
          {at ? <MessageTime at={at} /> : null}
        </span>
        {bubble ? (
          <div
            className={cn(
              'm3-prose min-w-0 px-3.5 py-2.5 text-[14px] leading-relaxed',
              mine ? 'rounded-2xl rounded-ss-sm bg-[#141A26] text-white dark:bg-field dark:text-ink' : 'w-full rounded-2xl rounded-se-sm border border-line bg-white dark:bg-panel',
              className,
            )}
          >
            {children}
          </div>
        ) : (
          children
        )}
      </div>
    </div>
  );
}
