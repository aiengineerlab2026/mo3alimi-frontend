'use client';

import { CheckCircle2, EyeOff, Loader2, Rocket, Save } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, ClientApiError } from './client-api';
import { COURSE_SAVED_EVENT } from './course-saved';
import { z } from 'zod';

type T = Dictionary['courses'];

/**
 * Save and publish for the whole course (shown on the course page and every lesson page to owners and editors).
 * Save accepts every lesson draft waiting for review; Publish saves first, then lists the course for learners.
 * Exams have no publish of their own: on a published course, Save also puts its finished draft exams live.
 */
export function CourseSaveBar({ t, courseId, status, unsaved, unpublishedExams = 0 }: { t: T; courseId: string; status: string; unsaved: number; /** Draft exams with questions (pages that list them). */ unpublishedExams?: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const published = status === 'published';
  const exams = published ? unpublishedExams : 0;
  const run = async (kind: 'save' | 'publish', path: `/${string}`, body?: object) => {
    setBusy(kind);
    setError(null);
    try {
      await bff(path, z.unknown(), { method: 'POST', ...(body ? { body } : {}) });
      window.dispatchEvent(new Event(COURSE_SAVED_EVENT));
      router.refresh();
    } catch (e) {
      setError((e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.errors.UNKNOWN);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white px-3 py-2 shadow-card dark:bg-panel">
      <span role="status" className={`flex h-[30px] items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium whitespace-nowrap ${published ? 'bg-success-soft text-success' : 'bg-amber-soft text-[#7A4E06]'}`}>
        {published ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : <span className="size-2 rounded-full bg-amber" aria-hidden="true" />}
        {published ? t.published : t.draft}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-subtle">{unsaved ? t.courseUnsaved.replace('{n}', String(unsaved)) : exams ? t.courseExamsUnpublished.replace('{n}', String(exams)) : t.courseAllSaved}</span>
      {error ? (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      ) : null}
      <Button type="button" variant="outline" disabled={!!busy || !(unsaved || exams)} onClick={() => void run('save', `/courses/${courseId}/save`)} className="h-9 rounded-[10px]">
        {busy === 'save' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
        {t.saveCourse}
      </Button>
      {published ? (
        <Button type="button" variant="ghost" disabled={!!busy} onClick={() => confirm(t.unpublishConfirm) && void run('publish', `/courses/${courseId}/publish`, { published: false })} className="h-9 rounded-[10px]">
          {busy === 'publish' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
          {t.unpublish}
        </Button>
      ) : (
        <Button type="button" disabled={!!busy} onClick={() => void run('publish', `/courses/${courseId}/publish`, { published: true })} className="h-9 rounded-[10px] shadow-brand">
          {busy === 'publish' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Rocket aria-hidden="true" />}
          {t.publishCourse}
        </Button>
      )}
    </div>
  );
}
