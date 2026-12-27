import { Sparkles } from 'lucide-react';

/** In-chat wait state: a small reply bubble with three bouncing dots where the answer will appear; no provider name. */
export function ThinkingStatus({ label }: { label: string }) {
  return (
    <div role="status" className="flex gap-2.5">
      <span aria-hidden="true" className="flex size-8 flex-none items-center justify-center rounded-[10px] bg-[#E7EEFC] text-brand dark:bg-brand/20">
        <Sparkles className="size-4" />
      </span>
      <div className="flex flex-col items-start gap-1">
        <span className="text-[11.5px] text-subtle">{label}</span>
        <span className="inline-flex h-10 items-center gap-[5px] rounded-2xl rounded-se-sm border border-line bg-white px-4 dark:bg-panel" aria-hidden="true">
          <span className="m3-typing size-[7px] rounded-full bg-brand" />
          <span className="m3-typing size-[7px] rounded-full bg-brand" />
          <span className="m3-typing size-[7px] rounded-full bg-brand" />
        </span>
      </div>
    </div>
  );
}
