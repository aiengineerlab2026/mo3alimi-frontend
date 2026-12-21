import type { ComponentProps, ReactNode } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Composites built only from shadcn/ui primitives (components/ui). */

export function Field({ label, name, hint, ...props }: { label: string; name: string; hint?: string } & ComponentProps<typeof Input>) {
  const id = `f-${name}`;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        name={name}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="h-11 rounded-xl border-[1.5px] px-4 text-base [@media(max-height:760px)]:h-10"
        {...props}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SubmitButton({ children, pending, icon: IconC }: { children: ReactNode; pending?: boolean; icon: LucideIcon }) {
  return (
    <Button type="submit" disabled={pending} className="mt-1 h-12 [@media(max-height:760px)]:h-11 gap-2.5 rounded-full text-base font-medium">
      {pending ? <Loader2 className="size-5 animate-spin" aria-hidden="true" /> : <IconC className="size-5 rtl:-scale-x-100" aria-hidden="true" />}
      {children}
    </Button>
  );
}

export function FormAlert({ tone = 'error', children }: { tone?: 'error' | 'success'; children: ReactNode }) {
  return (
    <Alert
      variant={tone === 'error' ? 'destructive' : 'default'}
      role={tone === 'error' ? 'alert' : 'status'}
      className={tone === 'error' ? 'border-danger/20 bg-danger-soft' : 'border-success/20 bg-success-soft text-success'}
    >
      <AlertDescription className={tone === 'error' ? 'text-danger' : 'text-success'}>{children}</AlertDescription>
    </Alert>
  );
}
