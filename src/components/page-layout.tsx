import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-1.5">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children ? <div className="text-[15px] text-subtle">{children}</div> : null}
    </header>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <Card className="border border-dashed border-line bg-field shadow-none ring-0">
      <CardContent className="p-8 text-center">
        <p className="font-medium">{title}</p>
        {body ? <p className="mx-auto mt-1 max-w-prose text-sm text-subtle">{body}</p> : null}
      </CardContent>
    </Card>
  );
}

export const Page = ({ children }: { children: ReactNode }) => <div className="p-6 lg:p-8">{children}</div>;
