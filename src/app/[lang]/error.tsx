'use client';

import { Button } from '@/components/ui/button';
import { RotateCcw } from 'lucide-react';

// Never render error.message: in production it can carry server internals. Show the digest for support.
export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const ar = typeof document !== 'undefined' && document.documentElement.lang === 'ar';
  return (
    <main role="alert" className="mx-auto flex max-w-3xl flex-1 flex-col justify-center gap-4 p-8">
      <h1 className="text-2xl font-semibold">{ar ? 'حدث خطأ ما.' : 'Something went wrong.'}</h1>
      {error.digest ? <p className="text-sm text-zinc-500">Ref: {error.digest}</p> : null}
      <Button type="button" variant="outline" onClick={reset} className="self-start">
        <RotateCcw aria-hidden="true" />
        {ar ? 'إعادة المحاولة' : 'Try again'}
      </Button>
    </main>
  );
}
