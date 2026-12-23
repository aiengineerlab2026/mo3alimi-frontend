'use client';

import { Loader2, Plus, Save, X, type LucideIcon } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';

/** Extra actions above the chat composer (Add section, and section tools while creating or editing). */
export function PreviewPills({ extras }: { extras?: { label: string; onClick: () => void }[] }) {
  if (!extras?.length) return null;
  return (
    <div className="mx-3 mt-4 mb-2 flex flex-wrap gap-2">
      {extras.map((a) => (
        <Button variant="ghost"
          key={a.label}
          type="button"
          onClick={a.onClick}
          className="inline-flex h-auto max-w-full items-center gap-1.5 rounded-full border border-brand-line whitespace-normal bg-brand-soft px-3 py-1.5 text-sm font-medium text-brand-strong hover:bg-brand-soft/80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <Plus className="size-3.5 flex-none" aria-hidden="true" />
          <span className="truncate">{a.label}</span>
        </Button>
      ))}
    </div>
  );
}

export interface CardAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
}

/**
 * Section action card (Timeline design): while a draft is open, "N unsaved parts · Discard · Save parts" on top;
 * the section actions in one even row below.
 */
export function SectionActionCard({
  draft,
  actions,
}: {
  draft?: { unsaved: string; discard: string; save: string; busy: boolean; onDiscard: () => void; onSave: () => void };
  actions: CardAction[];
}) {
  return (
    <div className="mx-3 mt-4 mb-2 flex flex-col gap-0.5 rounded-2xl border border-line bg-panel shadow-card">
      {draft ? (
        <div className="flex items-center gap-2 py-1.5 ps-3.5 pe-1.5">
          <span role="status" className="flex min-w-0 flex-1 items-center gap-2 text-sm text-ink-muted">
            <span className="size-2 flex-none rounded-full bg-amber" aria-hidden="true" />
            <span className="truncate">{draft.unsaved}</span>
          </span>
          <Button variant="ghost"
            type="button"
            disabled={draft.busy}
            onClick={draft.onDiscard}
            className="inline-flex h-9 flex-none items-center gap-1.5 rounded-[10px] px-3 text-sm text-danger hover:bg-danger-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
            {draft.discard}
          </Button>
          <Button variant="ghost"
            type="button"
            disabled={draft.busy}
            onClick={draft.onSave}
            className="inline-flex h-9 flex-none items-center gap-1.5 rounded-[10px] bg-brand px-4 text-sm font-medium text-white shadow-brand hover:bg-brand-strong focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
          >
            {draft.busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
            {draft.save}
          </Button>
        </div>
      ) : null}
      <div className={`m-1.5 grid auto-cols-fr grid-flow-col rounded-xl bg-field ${draft ? 'mt-0' : ''}`}>
        {actions.map((a, i) => (
          <Button variant="ghost"
            key={a.label}
            type="button"
            disabled={a.disabled}
            aria-pressed={a.pressed}
            title={a.label}
            onClick={a.onClick}
            className={cn('flex h-[38px] min-w-0 items-center justify-center gap-1 rounded-none border-0 px-1 text-[13px] font-normal text-ink hover:bg-line-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50 aria-pressed:bg-brand-soft aria-pressed:text-brand-strong', i ? 'border-s border-line' : 'rounded-s-xl', i === actions.length - 1 && 'rounded-e-xl')}
          >
            <a.icon className="size-4 flex-none" aria-hidden="true" />
            <span className="truncate">{a.label}</span>
          </Button>
        ))}
      </div>
    </div>
  );
}
