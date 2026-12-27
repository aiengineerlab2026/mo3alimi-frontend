import type { ComponentProps } from 'react';
import { cn } from 'cn';

/**
 * Switch on a native checkbox. shadcn's Switch (Base UI) server-renders a hidden input with an inline style, which the
 * nonce CSP blocks (see e2e/smoke.spec.ts), so this keeps its look with classes only. Wrap it in a <Label> with the text.
 */
export function NativeSwitch({ className, ...props }: Omit<ComponentProps<'input'>, 'type' | 'role'>) {
  return (
    <span className={cn('relative inline-flex flex-none', className)}>
      <input type="checkbox" role="switch" className="peer absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed" {...props} />
      <span
        aria-hidden="true"
        className="pointer-events-none flex h-5 w-9 items-center rounded-full bg-[#D6DCE6] p-0.5 transition-colors peer-checked:bg-brand peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-disabled:opacity-50 peer-checked:*:translate-x-4 rtl:peer-checked:*:-translate-x-4 dark:bg-line"
      >
        <span className="size-4 rounded-full bg-white shadow-xs transition-transform" />
      </span>
    </span>
  );
}
