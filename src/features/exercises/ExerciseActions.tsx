'use client';

import { CheckCheck, Dumbbell, Loader2, MessageSquare, Send, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { exerciseSchema, threadSchema } from './schemas';

function useRun(failed: string, errors: Record<string, string>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e instanceof ClientApiError ? errors[e.code] : undefined) ?? failed);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** An improvement exercise that did not fix the weakness: write and assign the next one for this learner. */
export function MorePracticeButton({ t, lang, studentId, lessonId }: { t: Dictionary['exercises']; lang: string; studentId: string; lessonId: string }) {
  const router = useRouter();
  const { busy, error, run } = useRun(t.failed, t.errors);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        className="rounded-xl"
        onClick={() =>
          void run(async () => {
            const e = await bff('/exercises/improvement', z.object({ id: z.uuid() }), { method: 'POST', body: { studentId, lessonId } });
            router.push(`/${lang}/teacher/exercises/${e.id}`);
          })
        }
      >
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Dumbbell aria-hidden="true" />}
        {t.morePractice}
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** Send a draft, or delete the exercise (with every learner answer). */
export function ExerciseActions({ t, lang, id, canAssign }: { t: Dictionary['exercises']; lang: string; id: string; canAssign: boolean }) {
  const router = useRouter();
  const { busy, error, run } = useRun(t.failed, t.errors);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {canAssign ? (
        <Button type="button" disabled={busy} className="rounded-xl" onClick={() => void run(async () => (await bff(`/exercises/${id}/assign`, exerciseSchema, { method: 'POST' }), router.refresh()))}>
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send className="rtl:-scale-x-100" aria-hidden="true" />}
          {t.assign}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        className="rounded-xl"
        onClick={() => {
          if (confirm(t.deleteConfirm))
            void run(async () => {
              await bff(`/exercises/${id}`, z.unknown(), { method: 'DELETE' });
              router.push(`/${lang}/teacher/exercises`);
            });
        }}
      >
        <Trash2 aria-hidden="true" />
        {t.delete}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Opens (or creates) the one-to-one thread with this person. */
export function MessageButton({ t, lang, userId, name }: { t: Dictionary['inbox']; lang: string; userId: string; name: string }) {
  const router = useRouter();
  const { busy, error, run } = useRun(t.failed, t.errors);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={busy}
        aria-label={`${t.message} ${name}`}
        onClick={() => void run(async () => router.push(`/${lang}/messages/${(await bff('/messages/threads', threadSchema, { method: 'POST', body: { userId } })).id}`))}
      >
        <MessageSquare aria-hidden="true" />
        {t.message}
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      ) : null}
    </>
  );
}

/** Marks the caller's notifications read: given ids on mount (`auto`), or all on click. */
export function MarkRead({ t, ids, auto }: { t: Dictionary['inbox']; ids?: string[]; auto?: boolean }) {
  const router = useRouter();
  const [done, setDone] = useState(false);
  const key = ids?.join(',');
  useEffect(() => {
    if (auto && key) void bff('/me/notifications/read', z.unknown(), { method: 'POST', body: { ids: key.split(',') } }).catch(() => undefined);
  }, [auto, key]);
  if (auto) return null;
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={done}
      className="rounded-xl"
      onClick={() => void bff('/me/notifications/read', z.unknown(), { method: 'POST', body: {} }).then(() => (setDone(true), router.refresh()), () => undefined)}
    >
      <CheckCheck aria-hidden="true" />
      {t.markAll}
    </Button>
  );
}
