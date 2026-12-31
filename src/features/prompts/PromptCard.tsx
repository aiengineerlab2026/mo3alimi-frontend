'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { bff } from '@/features/courses/client-api';

/** Removes every prompt from the caller's own list (the backend scopes it to them). */
export function DeleteAllPrompts({ label, confirmText }: { label: string; confirmText: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={busy}
      className="self-end text-danger hover:bg-danger-soft hover:text-danger"
      onClick={() => {
        if (busy || !confirm(confirmText)) return;
        setBusy(true);
        void bff('/prompts', z.unknown(), { method: 'DELETE' })
          .then(() => router.refresh())
          .catch(() => setBusy(false));
      }}
    >
      <Trash2 aria-hidden="true" />
      {label}
    </Button>
  );
}

export function PromptCard({
  id,
  title,
  kindLabel,
  body,
  deleteLabel,
  confirmDelete,
}: {
  id: string;
  title: string;
  kindLabel: string;
  body: string;
  deleteLabel: string;
  confirmDelete: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <li className="rounded-2xl border border-line p-4">
      <header className="mb-3 flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-medium text-pretty">{title}</h2>
          <p className="text-sm text-subtle">{kindLabel}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label={deleteLabel}
          title={deleteLabel}
          className="text-danger hover:bg-danger-soft hover:text-danger"
          onClick={() => {
            if (busy || !confirm(confirmDelete)) return;
            setBusy(true);
            void bff(`/prompts/${id}`, z.unknown(), { method: 'DELETE' })
              .then(() => router.refresh())
              .catch(() => setBusy(false));
          }}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </header>
      <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-xl bg-field p-4 text-[13px] leading-6" dir="auto">
        {body}
      </pre>
    </li>
  );
}
