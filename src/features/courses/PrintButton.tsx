'use client';

import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** The browser's print dialog, which also saves as PDF. */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button type="button" className="rounded-xl" onClick={() => window.print()}>
      <Printer aria-hidden="true" />
      {label}
    </Button>
  );
}
