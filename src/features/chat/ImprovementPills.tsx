'use client';

import { CircleCheck, CircleAlert, Dumbbell, ExternalLink, Loader2, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { bff } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';

export const suggestionSchema = z.object({ kind: z.literal('improvement'), studentId: z.uuid(), studentName: z.string(), lessonId: z.uuid(), lessonTitle: z.string(), courseTitle: z.string(), rating: z.enum(['good', 'fair']), again: z.boolean() });
export type Suggestion = z.output<typeof suggestionSchema>;

const statusSchema = z.object({ id: z.uuid(), status: z.enum(['generating', 'draft', 'assigned', 'failed']) });
type Job = { key: string; id: string | null; status: 'generating' | 'draft' | 'assigned' | 'failed' | 'error' };
const POLL_MS = 3000;
const MAX_POLLS = 60; // ponytail: ~3 minutes, then the exercise page has the final state

const chip = 'inline-flex h-auto min-h-[30px] max-w-full items-center gap-1.5 rounded-full border px-[11px] py-1 text-[12.5px] font-normal whitespace-normal focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';
const primary = `${chip} border-brand bg-brand text-white hover:bg-brand-strong hover:text-white`;
const secondary = `${chip} border-line bg-white text-ink hover:bg-field dark:bg-panel`;

/**
 * Next-step chips under the latest reply (design: "Next-step chips"): the suggested action, one per weak finished
 * lesson the server found, filled blue; "Message {name}" beside it, light. A press
 * writes the questions and assigns them to the learner as soon as they're ready; pressing it again rewrites the
 * learner's open improvement exercise for that lesson. The pill row then shows how it went, with a link to it.
 */
export function ImprovementPills({ t, items }: { t: Dictionary['chat']; items: Suggestion[] }) {
  const lang = usePathname().split('/')[1] === 'ar' ? 'ar' : 'en';
  const router = useRouter();
  const [job, setJob] = useState<Job | null>(null);
  const [messaging, setMessaging] = useState(false);
  const learners = [...new Map(items.map((s) => [s.studentId, s.studentName])).entries()];
  async function message(userId: string) {
    setMessaging(true);
    try {
      const thread = await bff('/messages/threads', z.object({ id: z.uuid() }), { method: 'POST', body: { userId } });
      router.push(`/${lang}/messages/${thread.id}`);
    } catch {
      setMessaging(false);
      setJob({ key: '', id: null, status: 'error' });
    }
  }

  // Follows the background generation until the exercise is assigned (or failed).
  useEffect(() => {
    if (job?.status !== 'generating' || !job.id) return;
    let n = 0;
    const timer = setInterval(() => {
      if (++n > MAX_POLLS) return clearInterval(timer);
      bff(`/exercises/${job.id}`, statusSchema).then(
        (e) => e.status !== 'generating' && setJob((j) => (j && j.id === e.id ? { ...j, status: e.status } : j)),
        () => undefined,
      );
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [job?.status, job?.id]);

  async function press(s: Suggestion) {
    const key = s.studentId + s.lessonId;
    setJob({ key, id: null, status: 'generating' });
    try {
      const e = await bff('/exercises/improvement', statusSchema, { method: 'POST', body: { studentId: s.studentId, lessonId: s.lessonId } });
      setJob({ key, id: e.id, status: e.status });
    } catch {
      setJob({ key, id: null, status: 'error' });
    }
  }

  const current = items.find((s) => s.studentId + s.lessonId === job?.key);
  const fill = (text: string, s: Suggestion) => text.replace('{lesson}', s.lessonTitle).replace('{name}', s.studentName);
  return (
    <div className="flex flex-col gap-1.5 ps-[42px]">
      <span className="text-[11.5px] text-subtle">{t.nextSteps}</span>
      <div className="flex flex-wrap gap-1.5">
        {items.map((s) => (
          <Button variant="ghost" key={s.studentId + s.lessonId} type="button" disabled={job?.status === 'generating'} onClick={() => void press(s)} className={primary}>
            {job?.status === 'generating' && job.key === s.studentId + s.lessonId ? <Loader2 className="size-[13px] flex-none animate-spin" aria-hidden="true" /> : <Dumbbell className="size-[13px] flex-none" aria-hidden="true" />}
            <span className="text-start" dir="auto">
              {fill(s.again ? t.improveAgain : t.improvePill, s)}
            </span>
          </Button>
        ))}
        {learners.map(([id, name]) => (
          <Button variant="ghost" key={id} type="button" disabled={messaging} onClick={() => void message(id)} className={secondary}>
            <MessageSquare className="size-[13px] flex-none rtl:-scale-x-100" aria-hidden="true" />
            <span className="text-start" dir="auto">
              {t.messageName.replace('{name}', name)}
            </span>
          </Button>
        ))}
      </div>
      {job?.status === 'error' && !current ? (
        <p role="status" className="flex items-center gap-1.5 text-xs text-danger">
          <CircleAlert className="size-3.5" aria-hidden="true" />
          {t.actionFailed}
        </p>
      ) : null}
      {job && current ? (
        <p role="status" className={`flex flex-wrap items-center gap-1.5 text-xs ${job.status === 'failed' || job.status === 'error' ? 'text-danger' : 'text-ink-muted'}`} dir="auto">
          {job.status === 'assigned' ? <CircleCheck className="size-3.5 text-success" aria-hidden="true" /> : job.status === 'failed' || job.status === 'error' ? <CircleAlert className="size-3.5" aria-hidden="true" /> : null}
          {fill(job.status === 'assigned' ? t.improveAssigned : job.status === 'failed' || job.status === 'error' ? t.improveFailed : job.status === 'draft' ? t.improveDraft : t.improveWorking, current)}
          {job.id && job.status !== 'generating' ? (
            <Link href={`/${lang}/teacher/exercises/${job.id}`} className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
              <ExternalLink className="size-3" aria-hidden="true" />
              {t.improveView}
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
