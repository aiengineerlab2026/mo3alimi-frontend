'use client';

import { Check, Copy, Eye, Loader2, Play, Save, Settings2, UserMinus, UserPlus, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { buttonVariants, Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ExerciseChat } from '@/features/exercises/ExerciseChat';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, ClientApiError } from './client-api';
import { RatingChip } from './CommunityViews';
import { membersSchema, overviewSchema, parseEmails, profileSchema, progressText, type Members, type Overview, type Profile } from './community';
import { CompanionView } from './CompanionView';
import { LearningSession } from './LearningSession';
import { loadLessonNotes } from './lesson-notes';
import { MessageButton } from '@/features/exercises/ExerciseActions';

type T = Dictionary['community'];
const MAX_INVITES = 50;
const inviteResultSchema = membersSchema.extend({ results: z.object({ invited: z.array(z.string()), alreadyMember: z.array(z.string()), notFound: z.array(z.string()) }) });

const errText = (t: T, e: unknown) => (e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed;

/** Join / start / continue, duplicate and preview (organizations, library courses) or manage (owner). */
export function JoinActions({ t, lang, overview }: { t: T; lang: string; overview: Overview }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errText(t, e));
      setBusy(false);
    }
  };
  const learn = `/${lang}/learn/${overview.id}`;
  const hasLessons = overview.lessons.length > 0;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {overview.isOwner ? (
          <Link href={`/${lang}/teacher/courses/${overview.id}`} className={buttonVariants({ className: 'rounded-xl' })}>
            <Settings2 aria-hidden="true" />
            {t.manage}
          </Link>
        ) : overview.joined ? (
          hasLessons ? (
            <Link href={learn} className={buttonVariants({ className: 'rounded-xl shadow-brand' })}>
              <Play className="rtl:-scale-x-100" aria-hidden="true" />
              {overview.progress?.status === 'not_started' ? t.start : overview.progress?.status === 'finished' ? t.review : t.continue}
            </Link>
          ) : null
        ) : !overview.canJoin ? null : (
          <Button
            type="button"
            disabled={busy}
            className="rounded-xl shadow-brand"
            onClick={() =>
              void run(async () => {
                await bff(`/courses/${overview.id}/join`, overviewSchema, { method: 'POST' });
                router.push(hasLessons ? learn : `/${lang}/learning`);
              })
            }
          >
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
            {t.join}
          </Button>
        )}
        {overview.canDuplicate ? (
          <Button
            type="button"
            disabled={busy}
            className="rounded-xl shadow-brand"
            onClick={() =>
              void run(async () => {
                const copy = await bff(`/courses/${overview.id}/duplicate`, z.object({ id: z.uuid() }), { method: 'POST' });
                router.push(`/${lang}/teacher/courses/${copy.id}?tab=settings`);
              })
            }
          >
            <Copy aria-hidden="true" />
            {t.duplicate}
          </Button>
        ) : null}
        {overview.canDuplicate && hasLessons ? (
          // Read-only: the lesson parts and a student preview; nothing to edit.
          <Link href={`/${lang}/teacher/courses/${overview.id}`} className={buttonVariants({ variant: 'outline', className: 'rounded-xl' })}>
            <Eye aria-hidden="true" />
            {t.previewCourse}
          </Link>
        ) : null}
      </div>
      {!hasLessons ? <p className="text-sm text-subtle">{t.noLessons}</p> : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function InviteActions({ t, lang, courseId, inviteId }: { t: T; lang: string; courseId: string; inviteId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const act = async (accept: boolean) => {
    setBusy(true);
    setError(false);
    try {
      if (accept) await bff(`/courses/${courseId}/join`, overviewSchema, { method: 'POST' });
      else await bff(`/me/invites/${inviteId}`, z.unknown(), { method: 'DELETE' });
      if (accept) router.push(`/${lang}/explore/${courseId}`);
      else router.refresh();
    } catch {
      setError(true);
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" disabled={busy} onClick={() => void act(true)} className="rounded-lg">
        <Check aria-hidden="true" />
        {t.accept}
      </Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void act(false)} className="rounded-lg">
        <X aria-hidden="true" />
        {t.decline}
      </Button>
      {error ? (
        <span role="alert" className="text-xs text-danger">
          {t.failed}
        </span>
      ) : null}
    </div>
  );
}

/** "Show on my profile" for a course you own (`own`) or joined. */
export function ProfileToggle({ t, courseId, own, value }: { t: T; courseId: string; own: boolean; value: boolean }) {
  const [on, setOn] = useState(value);
  const [busy, setBusy] = useState(false);
  const change = async (next: boolean) => {
    setOn(next);
    setBusy(true);
    try {
      await bff(own ? `/courses/${courseId}` : `/me/learning/${courseId}`, z.unknown(), { method: 'PATCH', body: { profileVisible: next } });
    } catch {
      setOn(!next);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Label className="font-normal leading-[inherit] select-auto flex cursor-pointer items-center gap-2 text-sm text-ink-muted">
      <input type="checkbox" checked={on} disabled={busy} onChange={(e) => void change(e.target.checked)} className="size-4 accent-brand" />
      {t.showOnProfile}
    </Label>
  );
}

export function ProfileEditor({ t, profile }: { t: T; profile: Profile }) {
  const router = useRouter();
  const [v, setV] = useState({ headline: profile.headline, bio: profile.bio });
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const save = async (e: FormEvent) => {
    e.preventDefault();
    setState('saving');
    try {
      await bff('/me/profile', profileSchema, { method: 'PATCH', body: v });
      setState('saved');
      router.refresh();
    } catch {
      setState('error');
    }
  };
  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel">
      <h2 className="font-semibold">{t.editProfile}</h2>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="p-headline">{t.headline}</Label>
        <Input id="p-headline" value={v.headline} maxLength={160} placeholder={t.headlinePh} onChange={(e) => setV({ ...v, headline: e.target.value })} className="h-11 rounded-xl" dir="auto" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="p-bio">{t.bio}</Label>
        <Textarea id="p-bio" value={v.bio} maxLength={2000} rows={4} placeholder={t.bioPh} onChange={(e) => setV({ ...v, bio: e.target.value })} className="rounded-xl" dir="auto" />
      </div>
      <p className="text-xs text-subtle">{t.profileNote}</p>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={state === 'saving'} className="rounded-xl">
          {state === 'saving' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          {t.save}
        </Button>
        <span role="status" className={state === 'error' ? 'text-sm text-danger' : 'text-sm text-subtle'}>
          {state === 'saved' ? t.saved : state === 'error' ? t.failed : ''}
        </span>
      </div>
    </form>
  );
}

/** Course "People & sharing" tab: public or private, profile listing, invitations and learners with their progress. */
export function CourseSharing({ t, inbox, lang, course, initial, isAdmin, canEdit = true }: { t: T; inbox: Dictionary['inbox']; lang: 'ar' | 'en'; course: { id: string; visibility: 'private' | 'public'; profileVisible: boolean }; initial: Members; isAdmin: boolean; canEdit?: boolean }) {
  const [visibility, setVisibility] = useState(course.visibility);
  const [data, setData] = useState(initial);
  const [who, setWho] = useState('');
  const [sent, setSent] = useState<{ invited: string[]; alreadyMember: string[]; notFound: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' });
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
    }
  };
  const changeVisibility = (next: 'private' | 'public') =>
    void run(async () => {
      setVisibility(next);
      try {
        await bff(`/courses/${course.id}`, z.unknown(), { method: 'PATCH', body: { visibility: next } });
      } catch (e) {
        setVisibility(visibility);
        throw e;
      }
    });
  const invite = (e: FormEvent) => {
    e.preventDefault();
    const { emails, invalid } = parseEmails(who);
    setSent(null);
    if (invalid.length) return setError(t.invalidEmails.replace('{list}', invalid.join(', ')));
    if (emails.length > MAX_INVITES) return setError(t.tooMany);
    if (!emails.length) return;
    void run(async () => {
      const r = await bff(`/courses/${course.id}/invites`, inviteResultSchema, { method: 'POST', body: { emails } });
      setData(r);
      setSent(r.results);
      // Emails without an account stay in the box, to fix or send again later.
      setWho(r.results.notFound.join('\n'));
    });
  };
  const card = 'flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel';
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {/* Visibility and profile listing are course settings: owners and editors only. */}
      {canEdit ? (
      <fieldset className={card}>
        <legend className="sr-only">{t.visibility}</legend>
        <h2 className="font-semibold">{t.visibility}</h2>
        {(['private', 'public'] as const).map((v) => (
          <Label key={v} className="font-normal leading-[inherit] text-[length:inherit] select-auto flex cursor-pointer items-start gap-2.5">
            <input type="radio" name="visibility" value={v} checked={visibility === v} disabled={busy} onChange={() => changeVisibility(v)} className="mt-1 size-4 accent-brand" />
            <span className="flex flex-col">
              <span className="font-medium">{t[v]}</span>
              <span className="text-sm text-subtle">{v === 'private' ? t.privateHint : isAdmin ? t.adminPublicHint : t.publicHint}</span>
            </span>
          </Label>
        ))}
        <div className="border-t border-line-soft pt-3">
          <ProfileToggle t={t} courseId={course.id} own value={course.profileVisible} />
        </div>
      </fieldset>
      ) : null}

      <section className={card} aria-labelledby="invite-h">
        <h2 id="invite-h" className="font-semibold">
          {t.invite}
        </h2>
        <form onSubmit={invite} className="flex flex-col gap-2">
          <Label htmlFor="invite-who" className="sr-only">
            {t.invitePh}
          </Label>
          <Textarea
            id="invite-who"
            value={who}
            rows={3}
            maxLength={MAX_INVITES * 260}
            placeholder={t.invitePh}
            autoComplete="off"
            spellCheck={false}
            aria-describedby="invite-hint"
            onChange={(e) => setWho(e.target.value)}
            className="rounded-xl"
            dir="ltr"
          />
          <p id="invite-hint" className="text-xs text-subtle">
            {t.inviteHint}
          </p>
          <Button type="submit" disabled={busy || !who.trim()} className="h-10 self-start rounded-xl">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
            {t.inviteSend}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        {sent ? (
          <div role="status" className="flex flex-col gap-1 rounded-xl bg-field px-3 py-2 text-sm">
            {sent.invited.length ? <p className="text-success">{t.resultInvited.replace('{n}', String(sent.invited.length))}</p> : null}
            {sent.alreadyMember.length ? <p className="text-ink-muted">{t.resultMember.replace('{list}', sent.alreadyMember.join(', '))}</p> : null}
            {sent.notFound.length ? <p className="text-danger">{t.resultNotFound.replace('{list}', sent.notFound.join(', '))}</p> : null}
          </div>
        ) : null}
        {data.invites.length ? (
          <div className="flex flex-col gap-1.5">
            <h3 className="text-sm font-medium text-ink-muted">{t.pending}</h3>
            <ul className="flex flex-col divide-y divide-line-soft">
              {data.invites.map((i) => (
                <li key={i.id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1 truncate" dir="auto">
                    {i.displayName}
                  </span>
                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void run(async () => setData(await bff(`/courses/${course.id}/invites/${i.id}`, membersSchema, { method: 'DELETE' })))}>
                    <X aria-hidden="true" />
                    {t.cancelInvite}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className={card} aria-labelledby="learners-h">
        <h2 id="learners-h" className="font-semibold">
          {t.learners} <span className="text-sm font-normal text-subtle tabular-nums">({data.members.length})</span>
        </h2>
        <p className="text-sm text-subtle">{t.askAssistant}</p>
        {data.members.length ? (
          <ul className="flex flex-col divide-y divide-line-soft">
            {data.members.map((m) => (
              <li key={m.userId} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link href={`/${lang}/profile/${m.userId}`} className="truncate font-medium hover:underline" dir="auto">
                    {m.displayName}
                  </Link>
                  <span className="text-xs text-subtle">
                    {progressText(m.progress, t)}
                    {m.progress.lastActiveAt ? ` · ${t.lastActive.replace('{d}', date.format(m.progress.lastActiveAt))}` : ''}
                  </span>
                  {m.progress.evaluations.some((e) => e.rating) ? (
                    <span className="mt-1 flex flex-wrap gap-1">
                      {m.progress.evaluations.map((e) => (
                        <RatingChip key={e.lessonId} t={t} evaluation={e} lesson={e.lessonIndex + 1} />
                      ))}
                    </span>
                  ) : null}
                </div>
                <span className="text-sm text-ink-muted tabular-nums">{t.progress.replace('{p}', String(m.progress.percent))}</span>
                <MessageButton t={inbox} lang={lang} userId={m.userId} name={m.displayName} />
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`${t.remove} ${m.displayName}`}
                  onClick={() => {
                    if (confirm(t.removeConfirm)) void run(async () => setData(await bff(`/courses/${course.id}/members/${m.userId}`, membersSchema, { method: 'DELETE' })));
                  }}
                >
                  <UserMinus aria-hidden="true" />
                  {t.remove}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-subtle">{t.noMembers}</p>
        )}
      </section>
    </div>
  );
}

/** Chat panel of a joined course: the learner's own lesson, resumed where they stopped. */
export function CourseLesson({ t, exercises, chat, lang, courseId, tutor }: { t: Dictionary['learning']; exercises: Dictionary['exercises']; chat: Dictionary['chat']; lang: string; courseId: string; tutor?: string }) {
  const router = useRouter();
  // Practice asked for after the lesson is played in this same chat panel; Exit returns to the lesson.
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => {
    window.dispatchEvent(new Event('m3:show-chat'));
  }, []);
  if (playing) return <ExerciseChat key={playing} t={exercises} chat={chat} lang={lang} assignmentId={playing} onExit={() => setPlaying(null)} />;
  return <LearningSession t={t} courseId={courseId} tutor={tutor} onLesson={(id) => void loadLessonNotes(id)} onPractice={setPlaying} onExit={() => router.push(`/${lang}/explore/${courseId}`)} />;
}

/** Main panel of a joined course: the lesson material, read-only. */
export function LessonMaterial({ t }: { t: Dictionary['courses'] }) {
  return (
    <div className="flex h-full min-h-0 flex-col p-4 lg:p-6">
      <CompanionView t={t} />
    </div>
  );
}

