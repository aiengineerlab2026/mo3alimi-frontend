'use client';

import { ArrowRight, BookOpen, Check, Copy, GraduationCap, KeyRound, Building2, Link2, LogOut, Mail, Send, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { createdTeacherSchema, directorySchema, type Directory, myOrganizationsSchema, staffSchema, teachersSchema, type MyOrganizations, type Overview, type Staff, type StaffRole, type Teachers } from './schemas';

type T = Dictionary['organizations'];
const tile = 'flex flex-col rounded-[18px] border border-line bg-white shadow-card dark:bg-panel';
const card = 'flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel';

function useRun(t: T) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed);
    } finally {
      setBusy(false);
    }
  };
  const alert = error ? (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  ) : null;
  return { busy, run, alert };
}

/** Building2 "Teachers" page: link existing teachers, create accounts, see links and assignments, unlink. */
export function OrganizationTeachers({ t, lang, initial, overview }: { t: T; lang: string; initial: Teachers; overview: Overview }) {
  const [data, setData] = useState(initial);
  const linkDlg = useRef<HTMLDialogElement>(null);
  const createDlg = useRef<HTMLDialogElement>(null);
  const [who, setWho] = useState('');
  const [form, setForm] = useState({ username: '', email: '', displayName: '' });
  const [temp, setTemp] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [found, setFound] = useState<Directory | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, run, alert } = useRun(t);

  // The box doubles as a search over teacher accounts not linked yet; refetches after each link.
  useEffect(() => {
    let live = true;
    const id = setTimeout(() => {
      bff(`/organization/teachers/directory?q=${encodeURIComponent(who.trim())}`, directorySchema)
        .then((r) => live && setFound(r.items))
        .catch(() => live && setFound([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [who, data]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(id);
  }, [notice]);

  const invite = (identifier: string) =>
    void run(async () => {
      setNotice(null);
      const next = await bff('/organization/teachers/link', teachersSchema, { method: 'POST', body: { identifier } });
      const added = next.teachers.find((x) => !data.teachers.some((y) => y.id === x.id));
      setData(next);
      setWho('');
      linkDlg.current?.close();
      setNotice(t.inviteSent.replace('{name}', added?.displayName ?? identifier));
    });
  const removeLink = (x: Teachers['teachers'][number]) => {
    const pending = x.status === 'pending';
    if (!confirm(pending ? t.cancelInviteConfirm : t.unlinkConfirm)) return;
    void run(async () => {
      setNotice(null);
      setData(await bff(`/organization/teachers/${x.id}`, teachersSchema, { method: 'DELETE' }));
      setNotice((pending ? t.inviteCancelled : t.unlinked).replace('{name}', x.displayName));
    });
  };
  const link = (e: FormEvent) => {
    e.preventDefault();
    invite(who);
  };
  const create = (e: FormEvent) => {
    e.preventDefault();
    setTemp(null);
    void run(async () => {
      const r = await bff('/organization/teachers', createdTeacherSchema, { method: 'POST', body: form });
      setData({ teachers: r.teachers });
      setTemp(r.temporaryPassword);
      setCopied(false);
      setForm({ username: '', email: '', displayName: '' });
      createDlg.current?.close();
    });
  };

  const active = data.teachers.filter((x) => x.status === 'active').length;
  const pending = data.teachers.length - active;
  const steps = [
    { label: t.stepCreate, done: true },
    { label: t.stepTeacher, done: active > 0, action: <Button type="button" className="h-10 rounded-xl" onClick={() => linkDlg.current?.showModal()}><UserPlus aria-hidden="true" />{t.addTeacher}</Button> },
    { label: t.stepAssign, done: data.teachers.some((x) => x.courses.length > 0), href: `/${lang}/teacher/courses` },
    { label: t.stepStudents, done: overview.students > 0, href: `/${lang}/teacher/courses` },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  const next = steps.findIndex((x) => !x.done);
  const tiles = [
    { label: t.tileTeachers, value: active, sub: active ? t.tileTeachersSub : t.tileTeachersNone, Icon: Users, tone: 'bg-brand-soft text-brand' },
    { label: t.tileCourses, value: overview.courses, sub: t.tilePublished.replace('{n}', String(overview.published)), Icon: BookOpen, tone: 'bg-amber-soft text-[#7A4E06]' },
    { label: t.tileStudents, value: overview.students, sub: t.tileStudentsSub, Icon: GraduationCap, tone: 'bg-success-soft text-success' },
    { label: t.tileInvites, value: pending, sub: t.tileInvitesSub, Icon: Mail, tone: 'bg-violet-soft text-[#5B3FB0]' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {tiles.map(({ label, value, sub, Icon, tone }) => (
          <li key={label} className={`${tile} gap-2 p-4`}>
            <span className="flex items-center gap-2 text-[13px] text-subtle">
              <span className={`flex size-7 items-center justify-center rounded-[9px] ${tone}`}>
                <Icon className="size-4" aria-hidden="true" />
              </span>
              {label}
            </span>
            <strong className="text-[28px] leading-none font-bold tabular-nums">{value}</strong>
            <span className="text-xs text-subtle">{sub}</span>
          </li>
        ))}
      </ul>

      {doneCount < steps.length ? (
        <section className={`${tile} gap-3 p-[18px]`} aria-labelledby="sch-setup">
          <div className="flex items-center gap-2.5">
            <h2 id="sch-setup" className="flex-1 text-base font-semibold">{t.setupTitle}</h2>
            <span className="text-[13px] text-subtle">{t.setupDone.replace('{n}', String(doneCount)).replace('{total}', String(steps.length))}</span>
          </div>
          <progress value={doneCount} max={steps.length} aria-labelledby="sch-setup" className="h-1.5 w-full appearance-none overflow-hidden rounded-full [&::-moz-progress-bar]:bg-success [&::-webkit-progress-bar]:bg-line-soft [&::-webkit-progress-value]:bg-success" />
          <ol className="flex flex-col">
            {steps.map((x, i) => (
              <li key={x.label} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === next ? 'bg-surface' : ''}`}>
                {x.done ? (
                  <span className="flex size-[22px] flex-none items-center justify-center rounded-full bg-success text-white">
                    <Check className="size-3.5" aria-hidden="true" />
                  </span>
                ) : (
                  <span className="size-[22px] flex-none rounded-full border-2 border-line" aria-hidden="true" />
                )}
                <span className={`flex-1 text-sm ${x.done ? 'text-subtle line-through' : ''}`}>
                  {x.label}
                  {x.done ? <span className="sr-only"> ({t.stepDone})</span> : null}
                </span>
                {i === next && x.action ? x.action : null}
                {i === next && x.href ? (
                  <Link href={x.href} className={cn(buttonVariants(), 'h-10 rounded-xl')}>
                    {t.open}
                    <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
                  </Link>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {alert}
      {notice ? (
        // Floating toast so the panel layout doesn't shift (main panels must not scroll).
        <div role="status" className="fixed inset-x-0 top-6 z-50 mx-auto flex w-[min(32rem,calc(100vw-2rem))] items-center gap-2 rounded-xl border border-success/20 bg-success-soft px-3 py-2 text-sm text-success shadow-lift">
          <Check className="size-4 flex-none" aria-hidden="true" />
          <span className="flex-1">{notice}</span>
          <Button type="button" size="icon-sm" variant="ghost" aria-label={t.close} onClick={() => setNotice(null)}>
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}
      {temp ? (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-line bg-amber-soft px-3 py-2 text-sm">
          <KeyRound className="size-4" aria-hidden="true" />
          <span>{t.created}</span>
          <code className="rounded bg-white px-2 py-0.5 font-mono dark:bg-panel" dir="ltr">
            {temp}
          </code>
          <Button type="button" size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(temp).then(() => setCopied(true))}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? t.copied : t.copy}
          </Button>
          <Button type="button" size="icon-sm" variant="ghost" aria-label={t.remove} onClick={() => setTemp(null)}>
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <section className={`${tile} gap-3 p-[18px]`} aria-labelledby="sch-list">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="sch-list" className="flex-1 text-base font-semibold">
            {t.listTitle} <span className="font-normal text-subtle tabular-nums">{data.teachers.length}</span>
          </h2>
          <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => linkDlg.current?.showModal()}>
            <Link2 aria-hidden="true" />
            {t.linkExisting}
          </Button>
          <Button type="button" className="h-10 rounded-xl" onClick={() => createDlg.current?.showModal()}>
            <UserPlus aria-hidden="true" />
            {t.createAccount}
          </Button>
        </div>
        {data.teachers.length ? (
          <ul className="flex flex-col divide-y divide-line-soft">
            {data.teachers.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link href={`/${lang}/profile/${x.id}`} className="truncate font-medium hover:underline" dir="auto">
                    {x.displayName}
                  </Link>
                  <span className="truncate text-xs text-subtle" dir="ltr">
                    {x.username}
                    {x.email ? ` · ${x.email}` : ''}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {x.courses.length ? x.courses.map((c) => `${c.title} (${t.roles[c.role]})`).join(' · ') : t.noCourses}
                  </span>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-xs ${x.status === 'active' ? 'bg-success-soft text-success' : 'bg-amber-soft text-[#7A4E06]'}`}>
                  {x.disabled ? t.disabledAccount : x.status === 'active' ? t.active : t.pending}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`${x.status === 'pending' ? t.cancelInvite : t.unlink}: ${x.displayName}`}
                  onClick={() => removeLink(x)}
                >
                  {x.status === 'pending' ? <X aria-hidden="true" /> : <UserMinus aria-hidden="true" />}
                  {x.status === 'pending' ? t.cancelInvite : t.unlink}
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-4 py-2">
            <div aria-hidden="true" className="relative h-[110px] w-[150px] flex-none">
              <span className="absolute start-5 top-0 flex size-[110px] items-center justify-center rounded-full bg-brand-soft text-brand">
                <Users className="size-10" strokeWidth={1.6} />
              </span>
              <span className="absolute end-0 top-3 flex size-[34px] items-center justify-center rounded-full bg-amber text-[13px] font-semibold text-white">M</span>
              <span className="absolute start-0 bottom-3 flex size-[30px] items-center justify-center rounded-full bg-success text-xs font-semibold text-white">Y</span>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-[15px] font-semibold">{t.none}</p>
              <p className="max-w-[340px] text-sm text-subtle">{t.noneBody}</p>
            </div>
          </div>
        )}
      </section>
      <dialog ref={linkDlg} aria-labelledby="linkDlg-h" className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-page p-0 text-ink shadow-card backdrop:bg-black/40">
        <form onSubmit={link} className="flex flex-col gap-3 p-5">
          <div className="flex items-start gap-2">
            <h2 id="linkDlg-h" className="flex-1 text-lg font-semibold">{t.linkTitle}</h2>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={t.close} onClick={() => linkDlg.current?.close()}>
              <X aria-hidden="true" />
            </Button>
          </div>
          <p className="text-sm text-subtle">{t.linkHint}</p>
          <Label htmlFor="sch-link" className="sr-only">
            {t.linkPh}
          </Label>
          <Input id="sch-link" value={who} onChange={(e) => setWho(e.target.value)} placeholder={t.linkPh} maxLength={254} autoComplete="off" dir="ltr" className="h-10 rounded-xl" />
          <Button type="submit" disabled={busy || who.trim().length < 3} className="h-10 self-start rounded-xl">
            <Link2 aria-hidden="true" />
            {t.link}
          </Button>
          {alert}
          <h3 className="mt-1 text-sm font-medium">{t.directoryTitle}</h3>
          {found === null ? null : found.length === 0 ? (
            <p className="text-sm text-subtle">{t.directoryEmpty}</p>
          ) : (
            <ul className="-mx-1 flex max-h-64 flex-col overflow-y-auto">
              {found.map((u) => (
                <li key={u.id} className="flex items-center gap-3 rounded-xl px-1 py-1.5 hover:bg-surface">
                  <span className="flex size-8 flex-none items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand" aria-hidden="true">
                    {u.displayName.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">{u.displayName}</span>
                    <span className="truncate text-xs text-subtle" dir="ltr">
                      @{u.username}
                    </span>
                  </span>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => invite(u.username)} aria-label={`${t.link}: ${u.displayName}`}>
                    <Send className="rtl:-scale-x-100" aria-hidden="true" />
                    {t.invite}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </form>
      </dialog>
      <dialog ref={createDlg} aria-labelledby="createDlg-h" className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-page p-0 text-ink shadow-card backdrop:bg-black/40">
        <form onSubmit={create} className="flex flex-col gap-3 p-5">
          <div className="flex items-start gap-2">
            <h2 id="createDlg-h" className="flex-1 text-lg font-semibold">{t.createTitle}</h2>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={t.close} onClick={() => createDlg.current?.close()}>
              <X aria-hidden="true" />
            </Button>
          </div>
          <p className="text-sm text-subtle">{t.createHint}</p>
          {(['displayName', 'username', 'email'] as const).map((k) => (
            <div key={k} className="flex flex-col gap-1">
              <Label htmlFor={`sch-${k}`}>{t[k]}</Label>
              <Input
                id={`sch-${k}`}
                type={k === 'email' ? 'email' : 'text'}
                required
                value={form[k]}
                onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))}
                maxLength={k === 'email' ? 254 : k === 'username' ? 32 : 80}
                autoComplete="off"
                dir={k === 'displayName' ? 'auto' : 'ltr'}
                className="h-10 rounded-xl"
              />
            </div>
          ))}
          <Button type="submit" disabled={busy} className="h-10 self-start rounded-xl">
            <UserPlus aria-hidden="true" />
            {t.create}
          </Button>
          {alert}
        </form>
      </dialog>
    </div>
  );
}

/** On an organization's course: who teaches it, as teacher or editor. Only the owning organization sees this. */
export function CourseStaff({ t, lang, courseId, initial }: { t: T; lang: string; courseId: string; initial: Staff }) {
  const [data, setData] = useState(initial);
  const [pick, setPick] = useState('');
  const [role, setRole] = useState<StaffRole>('teacher');
  const { busy, run, alert } = useRun(t);
  const put = (userId: string, r: StaffRole) => run(async () => setData(await bff(`/courses/${courseId}/staff/${userId}`, staffSchema, { method: 'PUT', body: { role: r } })));
  return (
    <section className={card} aria-labelledby="staff-h">
      <h2 id="staff-h" className="font-semibold">
        {t.staffTitle}
      </h2>
      <p className="text-sm text-subtle">{t.staffHint}</p>
      {data.available.length ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pick) void put(pick, role).then(() => setPick(''));
          }}
        >
          <div className="flex flex-col gap-1">
            <Label htmlFor="staff-pick">{t.pick}</Label>
            <NativeSelect id="staff-pick" value={pick} onChange={(e) => setPick(e.target.value)} className="h-10 min-w-48 rounded-xl">
              <NativeSelectOption value="">{t.pick}</NativeSelectOption>
              {data.available.map((a) => (
                <NativeSelectOption key={a.id} value={a.id}>
                  {a.displayName}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="staff-role">{t.role}</Label>
            <NativeSelect id="staff-role" value={role} onChange={(e) => setRole(e.target.value as StaffRole)} className="h-10 rounded-xl">
              {(['teacher', 'editor'] as const).map((r) => (
                <NativeSelectOption key={r} value={r}>
                  {t.roles[r]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Button type="submit" disabled={busy || !pick} className="h-10 rounded-xl">
            <UserPlus aria-hidden="true" />
            {t.assign}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-subtle">
          {t.noAvailable}{' '}
          <Link href={`/${lang}/organization`} className="font-medium text-brand hover:underline">
            {t.manageTeachers}
          </Link>
        </p>
      )}
      <p className="text-xs text-subtle">
        {t.roles.teacher}: {t.roleHint.teacher}. {t.roles.editor}: {t.roleHint.editor}.
      </p>
      {alert}
      {data.staff.length ? (
        <ul className="flex flex-col divide-y divide-line-soft">
          {data.staff.map((s) => (
            <li key={s.userId} className="flex flex-wrap items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate font-medium" dir="auto">
                {s.displayName}
              </span>
              <Label htmlFor={`staff-${s.userId}`} className="sr-only">
                {s.displayName}
              </Label>
              <NativeSelect id={`staff-${s.userId}`} value={s.role} disabled={busy} onChange={(e) => void put(s.userId, e.target.value as StaffRole)} className="h-9 rounded-xl">
                {(['teacher', 'editor'] as const).map((r) => (
                  <NativeSelectOption key={r} value={r}>
                    {t.roles[r]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                aria-label={`${t.remove} ${s.displayName}`}
                onClick={() => void run(async () => setData(await bff(`/courses/${courseId}/staff/${s.userId}`, staffSchema, { method: 'DELETE' })))}
              >
                <Trash2 aria-hidden="true" />
                {t.remove}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-subtle">{t.noStaff}</p>
      )}
    </section>
  );
}

/** A teacher's organizations: accept or decline requests, leave an organization. */
/** Teacher home: pending organization invitations, answerable in place. Renders nothing once none are pending. */
export function OrganizationInviteBanner({ t, initial }: { t: T; initial: MyOrganizations }) {
  const [data, setData] = useState(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, run, alert } = useRun(t);
  const pending = data.items.filter((s) => s.status === 'pending');
  if (!pending.length && !notice) return null;
  const answer = (s: MyOrganizations['items'][number], accept: boolean) =>
    void run(async () => {
      setData(await bff(accept ? `/me/organizations/${s.id}/accept` : `/me/organizations/${s.id}`, myOrganizationsSchema, { method: accept ? 'POST' : 'DELETE' }));
      setNotice((accept ? t.joined : t.declined).replace('{name}', s.displayName));
    });
  return (
    <section aria-label={t.invitesTitle} className="mb-6 flex flex-col gap-2">
      {alert}
      {notice ? (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-soft px-3 py-2 text-sm text-success">
          <Check className="size-4 flex-none" aria-hidden="true" />
          {notice}
        </p>
      ) : null}
      {pending.map((s) => (
        <div key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel">
          <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
            <Building2 className="size-5" />
          </span>
          <p className="min-w-0 flex-1 text-sm">
            <strong className="font-semibold" dir="auto">
              {s.displayName}
            </strong>{' '}
            {t.invitedYou}
          </p>
          <Button type="button" size="sm" disabled={busy} className="rounded-xl" onClick={() => answer(s, true)}>
            <Check aria-hidden="true" />
            {t.accept}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} className="rounded-xl" onClick={() => answer(s, false)}>
            <X aria-hidden="true" />
            {t.decline}
          </Button>
        </div>
      ))}
    </section>
  );
}

export function MyOrganizationsList({ t, initial }: { t: T; initial: MyOrganizations }) {
  const [data, setData] = useState(initial);
  const { busy, run, alert } = useRun(t);
  if (!data.items.length)
    return (
      <div className="flex flex-col gap-1 rounded-2xl border border-dashed border-line bg-field p-8">
        <p className="font-medium">{t.myOrganizationsEmpty}</p>
        <p className="text-sm text-subtle">{t.myOrganizationsEmptyBody}</p>
      </div>
    );
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {alert}
      <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
        {data.items.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium" dir="auto">
                {s.displayName}
              </span>
              <span className="text-xs text-subtle">{s.status === 'pending' ? t.pending : t.courseCount.replace('{n}', String(s.courseCount))}</span>
            </div>
            {s.status === 'pending' ? (
              <>
                <Button type="button" size="sm" disabled={busy} className="rounded-xl" onClick={() => void run(async () => setData(await bff(`/me/organizations/${s.id}/accept`, myOrganizationsSchema, { method: 'POST' })))}>
                  <Check aria-hidden="true" />
                  {t.accept}
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={busy} className="rounded-xl" onClick={() => void run(async () => setData(await bff(`/me/organizations/${s.id}`, myOrganizationsSchema, { method: 'DELETE' })))}>
                  <X aria-hidden="true" />
                  {t.decline}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (confirm(t.leaveConfirm)) void run(async () => setData(await bff(`/me/organizations/${s.id}`, myOrganizationsSchema, { method: 'DELETE' })));
                }}
              >
                <LogOut className="rtl:-scale-x-100" aria-hidden="true" />
                {t.leave}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
