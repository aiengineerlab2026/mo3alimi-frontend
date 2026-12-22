import { Loader2 } from 'lucide-react';
import { GrowingBook } from '@/components/brand/Logo';

/** In-chat wait state: brand mark, short status with animated dots and a spinner; no provider name. */
export function ThinkingStatus({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-2.5 rounded-2xl bg-brand-soft px-3 py-2.5 text-brand">
      <GrowingBook size={22} className="motion-safe:animate-pulse" />
      <span className="flex min-w-0 flex-1 items-baseline gap-1 text-[15px] font-semibold tracking-tight">
        {label}
        <span className="flex gap-0.5" aria-hidden="true">
          <span className="size-1 rounded-full bg-current motion-safe:animate-bounce" />
          <span className="size-1 rounded-full bg-current motion-safe:animate-bounce motion-safe:[animation-delay:150ms]" />
          <span className="size-1 rounded-full bg-current motion-safe:animate-bounce motion-safe:[animation-delay:300ms]" />
        </span>
      </span>
      <Loader2 className="size-4 flex-none motion-safe:animate-spin" aria-hidden="true" />
    </div>
  );
}
