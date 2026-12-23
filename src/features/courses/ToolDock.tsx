import type { ReactNode } from 'react';

/** Warm dark floating toolbar at the bottom of the canvas (Slash commands + Warm paper designs). Left out of downloads and clips. */
export function ToolDock({ children }: { children: ReactNode }) {
  return (
    <div
      data-no-export
      className="absolute bottom-4 left-1/2 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-[14px] bg-[#3A2E1E] p-[5px] text-[#C9D2E3] shadow-[0_18px_34px_-16px_rgba(10,20,50,.7)] ring-1 ring-white/10"
    >
      {children}
    </div>
  );
}

export function DockDivider() {
  return <span className="mx-1 h-[18px] w-px flex-none bg-white/20" aria-hidden="true" />;
}

/** Button style for the dark dock. */
export const dockButton = 'size-8 flex-none rounded-[9px] text-[#C9D2E3] hover:bg-white/10 hover:text-white aria-pressed:bg-white/15 aria-pressed:text-white disabled:opacity-40 dark:hover:bg-white/10';
