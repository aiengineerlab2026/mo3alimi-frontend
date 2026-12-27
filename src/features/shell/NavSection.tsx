'use client';

import { Button } from '@/components/ui/button';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { cn } from 'cn';

/** A parent row (icon, label, chevron) whose pages fold under it. */
export function NavSection({ label, icon, open, onToggle, children }: { label: string; icon: ReactNode; open: boolean; onToggle: () => void; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-label={label} className="flex flex-col">
      <Button
        type="button"
        variant="ghost"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className={cn(
          'flex h-10 w-full flex-none items-center justify-start gap-3 rounded-xl px-3 text-start font-normal hover:text-white aria-expanded:bg-white/10 aria-expanded:text-white text-[14.5px] focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none',
          open ? 'bg-white/10 font-semibold text-white' : 'text-white/85 hover:bg-white/10 hover:text-white',
        )}
      >
        {icon}
        <span className="flex-1 truncate">{label}</span>
        <ChevronDown className={cn('size-4 flex-none transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </Button>
      <div id={id} hidden={!open} className="flex flex-col gap-px pt-0.5 pb-1">
        {children}
      </div>
    </div>
  );
}

/** The dot a child page carries: an outline ring, or a glowing saffron dot for the page you're on. */
export function NavDot({ active }: { active: boolean }) {
  return <span aria-hidden="true" className={cn('size-[7px] flex-none rounded-full', active ? 'bg-amber shadow-[0_0_0_3px_rgb(233_162_59/.25)]' : 'border-[1.5px] border-[#5D74B0]')} />;
}

/** A child page under a NavSection. */
export function NavDotLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-[34px] flex-none items-center gap-3 rounded-xl ps-5 pe-3 text-sm focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none',
        active ? 'font-medium text-white' : 'text-[#C9D3EA] hover:bg-white/10 hover:text-white',
      )}
    >
      <NavDot active={active} />
      <span className="truncate">{label}</span>
    </Link>
  );
}
