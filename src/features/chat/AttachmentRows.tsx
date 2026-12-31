'use client';

import { Check, CircleAlert, Loader2, X } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';

export interface Attachment {
  key: string;
  file: File;
  /** picked: not sent yet · uploading → reading (the server extracts it) → ready, or failed. */
  state: 'picked' | 'uploading' | 'reading' | 'ready' | 'failed';
  share: number;
  /** Ready only: pages, slides… with the label for this file's kind. */
  units?: string;
}
export interface AttachmentLabels {
  remove: string;
  reading: string;
  read: string;
  failed: string;
}

const ext = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toUpperCase().slice(0, 4) ?? 'FILE';
const BADGE: Record<string, string> = { PDF: 'bg-danger-soft text-danger', PPTX: 'bg-amber-soft text-alert', DOCX: 'bg-brand-soft text-brand' };
const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** "Upload progress" design: one row per file with its type, then its size, upload bar, reading state or page count. */
export function AttachmentRows({ items, labels, onRemove }: { items: Attachment[]; labels: AttachmentLabels; onRemove?: (key: string) => void }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((a) => (
        <li
          key={a.key}
          className={cn('flex items-center gap-2.5 rounded-xl border px-2.5 py-2', a.state === 'ready' ? 'border-success/25 bg-success-soft/50' : a.state === 'failed' ? 'border-danger/25 bg-danger-soft/40' : 'border-line-soft bg-field/50')}
        >
          <span className={cn('flex size-[30px] flex-none items-center justify-center rounded-lg text-[8px] font-extrabold tracking-wide', BADGE[ext(a.file.name)] ?? 'bg-field text-ink-muted')}>{ext(a.file.name)}</span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span dir="auto" className="truncate text-[13px] font-medium">
              {a.file.name}
            </span>
            {a.state === 'uploading' ? (
              <span className="flex items-center gap-2">
                <progress
                  value={a.share}
                  max={1}
                  aria-label={a.file.name}
                  className="h-[5px] flex-1 appearance-none overflow-hidden rounded-full bg-brand-soft [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-brand-soft [&::-webkit-progress-value]:bg-brand"
                />
                <span className="text-[11.5px] text-ink-muted tabular-nums">{Math.round(a.share * 100)}%</span>
              </span>
            ) : a.state === 'reading' ? (
              <span className="flex items-center gap-1 text-[11.5px] text-ink-muted">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                {labels.reading}
              </span>
            ) : a.state === 'ready' ? (
              <span className="flex items-center gap-1 text-[11.5px] text-success">
                <Check className="size-3" aria-hidden="true" />
                {labels.read.replace('{units}', a.units ?? '')}
              </span>
            ) : a.state === 'failed' ? (
              <span className="flex items-center gap-1 text-[11.5px] text-danger">
                <CircleAlert className="size-3" aria-hidden="true" />
                {labels.failed}
              </span>
            ) : (
              <span className="text-[11.5px] text-ink-muted">{size(a.file.size)}</span>
            )}
          </span>
          {onRemove && a.state !== 'uploading' && a.state !== 'reading' ? (
            <Button
              variant="ghost"
              type="button"
              onClick={() => onRemove(a.key)}
              aria-label={labels.remove.replace('{name}', a.file.name)}
              title={labels.remove.replace('{name}', a.file.name)}
              className="flex size-[22px] flex-none items-center justify-center rounded-full bg-field p-0 text-ink-muted hover:bg-line-soft hover:text-ink"
            >
              <X className="size-[11px]" aria-hidden="true" />
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
