import { GrowingBook } from '@/components/brand/Logo';

/** In-chat wait state: brand mark + short status, no provider name. */
export function ThinkingStatus({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-2.5 rounded-2xl bg-brand-soft px-3 py-2.5 text-brand">
      <GrowingBook size={22} className="motion-safe:animate-pulse" />
      <span className="text-[15px] font-semibold tracking-tight">{label}</span>
    </div>
  );
}
