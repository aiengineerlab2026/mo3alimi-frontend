'use client';

import { Loader2, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { bff } from './client-api';
import { courseSchema } from './types';

/**
 * Deletes a course from the course list. Shown only on courses the viewer created (the list holds only their own);
 * the backend still checks the caller is the creator or an admin.
 */
export function DeleteCourseButton({ courseId, label, confirmText, failed, className }: { courseId: string; label: string; confirmText: string; failed: string; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      disabled={busy}
      aria-label={label}
      title={label}
      className={className}
      onClick={async () => {
        if (!confirm(confirmText)) return;
        setBusy(true);
        try {
          await bff(`/courses/${courseId}`, courseSchema.optional(), { method: 'DELETE' });
          router.refresh();
        } catch {
          alert(failed);
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
    </Button>
  );
}
