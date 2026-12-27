'use client';

import { BookOpen, Check, Copy, Send, KeyRound, Link2, LogOut, Plus, Settings2, Trash2, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { classesSchema, createdStudentSchema, myClassesSchema, studentDirectorySchema, type Classes, type MyClasses, type StudentDirectory } from './schemas';

type T = Dictionary['organizations'];
const tile = 'flex flex-col rounded-[18px] border border-line bg-white shadow-card dark:bg-panel';
const tints = ['bg-brand-soft text-brand', 'bg-amber-soft text-[#7A4E06]', 'bg-success-soft text-success', 'bg-violet-soft text-violet'];
const dlg = 'm-auto w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-page p-0 text-ink shadow-card backdrop:bg-black/40';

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

function Dialog({ id, title, close, children, onSubmit, t }: { id: string; title: string; close: () => void; children: React.ReactNode; onSubmit: (e: FormEvent) => void; t: T }) {
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 p-5">
      <div className="flex items-start gap-2">
        <h2 id={id} className="flex-1 text-lg font-semibold">
          {title}
        </h2>
        <Button type="button" size="icon-sm" variant="ghost" aria-label={t.close} onClick={close}>
          <X aria-hidden="true" />
        </Button>
      </div>
      {children}
    </form>
  );
}

/** Organization "Classes" page: create classes, add students (link or create accounts), assign the organization's courses. */
export function OrganizationClasses({ t, initial }: { t: T; initial: Classes }) {
  const [data, setData] = useState(initial);
  const [name, setName] = useState('');
  const [target, setTarget] = useState<string | null>(null); // class the dialogs act on
  const [who, setWho] = useState('');
  const [form, setForm] = useState({ username: '', email: '', displayName: '' });
  const [pick, setPick] = useState('');
  const [manage, setManage] = useState<string | null>(null); // class in the manage dialog
  const manageRef = useRef<HTMLDialogElement>(null);
  const [temp, setTemp] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const newDlg = useRef<HTMLDialogElement>(null);
  const linkDlg = useRef<HTMLDialogElement>(null);
  const createDlg = useRef<HTMLDialogElement>(null);
  const { busy, run, alert } = useRun(t);
  const [found, setFound] = useState<StudentDirectory | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());

  // While the link dialog is open: every student not already in this class (the organization's first).
  useEffect(() => {
    if (!target) return;
    let live = true;
    const id = setTimeout(() => {
      bff(`/organization/classes/${target}/students/directory?q=${encodeURIComponent(who.trim())}`, studentDirectorySchema)
        .then((r) => live && setFound(r.items))
        .catch(() => live && setFound([]));
    }, 250);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [who, target, data]);
  const toggle = (id: string) =>
    setChosen((c) => {
      const next = new Set(c);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const sendRequests = () =>
    void run(async () => {
      if (!target || !chosen.size) return;
      setData(await bff(`/organization/classes/${target}/students/requests`, classesSchema, { method: 'POST', body: { studentIds: [...chosen] } }));
      setChosen(new Set());
      setWho('');
      linkDlg.current?.close();
    });

  const create = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      setData(await bff('/organization/classes', classesSchema, { method: 'POST', body: { name } }));
      setName('');
      newDlg.current?.close();
    });
  };
  const link = (e: FormEvent) => {
    e.preventDefault();
    if (target)
      void run(async () => {
        setData(await bff(`/organization/classes/${target}/students/link`, classesSchema, { method: 'POST', body: { identifier: who } }));
        setWho('');
        linkDlg.current?.close();
      });
  };
  const createStudent = (e: FormEvent) => {
    e.preventDefault();
    if (target)
      void run(async () => {
        const r = await bff(`/organization/classes/${target}/students`, createdStudentSchema, { method: 'POST', body: { ...form, email: form.email.trim() || null } });
        setData({ classes: r.classes, courses: r.courses });
        setTemp(r.temporaryPassword);
        setCopied(false);
        setForm({ username: '', email: '', displayName: '' });
        createDlg.current?.close();
      });
  };
  const manageDlg = (classId: string) => {
    setManage(classId);
    setPick('');
    manageRef.current?.showModal();
  };
  const managed = data.classes.find((c) => c.id === manage);
  const free = managed ? data.courses.filter((x) => !managed.courses.some((y) => y.id === x.id)) : [];
  const open = (ref: React.RefObject<HTMLDialogElement | null>, classId: string) => {
    setTarget(classId);
    ref.current?.showModal();
  };

  return (
    <div className="@container flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-sm text-subtle">{t.classesIntro}</p>
        <Button type="button" className="h-10 rounded-xl" onClick={() => newDlg.current?.showModal()}>
          <Plus aria-hidden="true" />
          {t.newClass}
        </Button>
      </div>
      {alert}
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

      {/* The grid scrolls inside the panel; the page itself stays put. */}
      <ul className="grid min-h-0 flex-1 auto-rows-min gap-3 overflow-y-auto @lg:grid-cols-2 @4xl:grid-cols-3">
        {data.classes.map((c, i) => {
          const empty = !c.students.length && !c.courses.length;
          return (
            <li key={c.id} className={`${tile} gap-3 p-4`}>
              <div className="flex items-center gap-2.5">
                <span className={`flex size-10 flex-none items-center justify-center rounded-xl ${tints[i % tints.length]}`} aria-hidden="true">
                  <Users className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <h2 className="truncate text-base font-semibold" dir="auto">
                    {c.name}
                  </h2>
                  <span className="truncate text-xs text-subtle">
                    {t.studentsCount.replace('{n}', String(c.students.length))} · {t.coursesCount.replace('{n}', String(c.courses.length))}
                  </span>
                </span>
                <Button type="button" size="icon-sm" variant="ghost" aria-label={`${t.manageClass}: ${c.name}`} title={t.manageClass} onClick={() => manageDlg(c.id)}>
                  <Settings2 aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label={`${t.deleteClass}: ${c.name}`}
                  title={t.deleteClass}
                  className="text-danger hover:bg-danger-soft hover:text-danger"
                  onClick={() => {
                    if (confirm(t.deleteClassConfirm)) void run(async () => setData(await bff(`/organization/classes/${c.id}`, classesSchema, { method: 'DELETE' })));
                  }}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
              {empty ? (
                <div className="flex flex-col gap-2 rounded-xl bg-field p-3">
                  <p className="text-sm text-subtle">{t.classEmpty}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <Button type="button" size="sm" className="rounded-xl" onClick={() => open(linkDlg, c.id)}>
                      <UserPlus aria-hidden="true" />
                      {t.addStudents}
                    </Button>
                    <Button type="button" size="sm" variant="outline" className="rounded-xl" onClick={() => manageDlg(c.id)}>
                      <BookOpen aria-hidden="true" />
                      {t.assignCourse}
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    <span className="flex" aria-hidden="true">
                      {c.students.slice(0, 4).map((s, j) => (
                        <span key={s.id} className={`-ms-1.5 flex size-[26px] items-center justify-center rounded-full text-[11px] font-semibold ring-2 ring-white first:ms-0 dark:ring-panel ${tints[j % tints.length]}`}>
                          {s.displayName.slice(0, 1).toUpperCase()}
                        </span>
                      ))}
                      {c.students.length > 4 ? <span className="ms-1.5 self-center text-xs text-subtle">+{c.students.length - 4}</span> : null}
                    </span>
                    <span className="text-[13px]">{t.studentsCount.replace('{n}', String(c.students.length))}</span>
                    {c.students.some((s) => s.status === 'pending') ? (
                      <span className="rounded-full bg-amber-soft px-2 py-0.5 text-xs text-[#7A4E06]">{t.invitedCount.replace('{n}', String(c.students.filter((s) => s.status === 'pending').length))}</span>
                    ) : null}
                  </div>
                  {c.courses.length ? (
                    <ul className="flex flex-wrap gap-1.5" aria-label={t.coursesTitle}>
                      {c.courses.map((x) => (
                        <li key={x.id} className="inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-full bg-brand-soft px-2.5 text-xs text-brand">
                          <BookOpen className="size-3.5 flex-none" aria-hidden="true" />
                          <span className="truncate" dir="auto">
                            {x.title}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-subtle">{t.noClassCourses}</p>
                  )}
                </>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-line-soft pt-2">
                <Button type="button" size="sm" variant="ghost" className="rounded-xl" onClick={() => open(linkDlg, c.id)}>
                  <Link2 aria-hidden="true" />
                  {t.linkExisting}
                </Button>
                <Button type="button" size="sm" variant="ghost" className="rounded-xl" onClick={() => open(createDlg, c.id)}>
                  <UserPlus aria-hidden="true" />
                  {t.createAccount}
                </Button>
              </div>
            </li>
          );
        })}
        <li>
          <Button
            type="button"
            variant="ghost"
            onClick={() => newDlg.current?.showModal()}
            className="flex size-full min-h-40 whitespace-normal hover:bg-transparent flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-line text-sm font-medium text-subtle hover:border-brand-line hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
          >
            <Plus className="size-5" aria-hidden="true" />
            {data.classes.length ? t.newClass : t.noClasses}
            {data.classes.length ? null : <span className="max-w-64 text-center text-xs font-normal">{t.noClassesBody}</span>}
          </Button>
        </li>
      </ul>

      <dialog ref={newDlg} aria-labelledby="cls-new-h" className={dlg}>
        <Dialog id="cls-new-h" title={t.newClass} close={() => newDlg.current?.close()} onSubmit={create} t={t}>
          <Label htmlFor="cls-name">{t.className}</Label>
          <Input id="cls-name" required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} dir="auto" className="h-10 rounded-xl" />
          <Button type="submit" disabled={busy || !name.trim()} className="h-10 self-start rounded-xl">
            <Plus aria-hidden="true" />
            {t.createClass}
          </Button>
          {alert}
        </Dialog>
      </dialog>
      <dialog ref={manageRef} aria-labelledby="cls-manage-h" className={dlg} onClose={() => setManage(null)}>
        {managed ? (
          <div className="flex max-h-[85vh] flex-col gap-4 overflow-y-auto p-5">
            <div className="flex items-start gap-2">
              <h2 id="cls-manage-h" className="min-w-0 flex-1 truncate text-lg font-semibold" dir="auto">
                {managed.name}
              </h2>
              <Button type="button" size="icon-sm" variant="ghost" aria-label={t.close} onClick={() => manageRef.current?.close()}>
                <X aria-hidden="true" />
              </Button>
            </div>
            {alert}
            <section aria-labelledby="cls-manage-st" className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="cls-manage-st" className="flex-1 text-sm font-medium">
                  {t.studentsTitle} <span className="font-normal text-subtle tabular-nums">{managed.students.length}</span>
                </h3>
                <Button type="button" size="sm" variant="outline" className="rounded-xl" onClick={() => open(linkDlg, managed.id)}>
                  <Link2 aria-hidden="true" />
                  {t.linkExisting}
                </Button>
                <Button type="button" size="sm" className="rounded-xl" onClick={() => open(createDlg, managed.id)}>
                  <UserPlus aria-hidden="true" />
                  {t.createAccount}
                </Button>
              </div>
              {managed.students.length ? (
                <ul className="flex flex-col divide-y divide-line-soft">
                  {managed.students.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-2 py-1.5">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium" dir="auto">
                          {s.displayName}
                        </span>
                        <span className="truncate text-xs text-subtle" dir="ltr">
                          {s.username}
                          {s.email ? ` · ${s.email}` : ''}
                        </span>
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs ${s.status === 'active' ? 'bg-success-soft text-success' : 'bg-amber-soft text-[#7A4E06]'}`}>{s.status === 'active' ? t.inClass : t.pending}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        aria-label={`${s.status === 'pending' ? t.cancelInvite : t.removeStudent}: ${s.displayName}`}
                        onClick={() => {
                          if (s.status === 'pending' || confirm(t.removeStudentConfirm)) void run(async () => setData(await bff(`/organization/classes/${managed.id}/students/${s.id}`, classesSchema, { method: 'DELETE' })));
                        }}
                      >
                        {s.status === 'pending' ? <X aria-hidden="true" /> : <UserMinus aria-hidden="true" />}
                        {s.status === 'pending' ? t.cancelInvite : t.removeStudent}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-subtle">{t.noStudents}</p>
              )}
            </section>
            <section aria-labelledby="cls-manage-co" className="flex flex-col gap-2">
              <h3 id="cls-manage-co" className="text-sm font-medium">
                {t.coursesTitle} <span className="font-normal text-subtle tabular-nums">{managed.courses.length}</span>
              </h3>
              {managed.courses.length ? (
                <ul className="flex flex-col divide-y divide-line-soft">
                  {managed.courses.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 py-1.5">
                      <BookOpen className="size-4 flex-none text-subtle" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate text-sm" dir="auto">
                        {x.title}
                      </span>
                      <Button type="button" size="sm" variant="ghost" disabled={busy} aria-label={`${t.unassignCourse}: ${x.title}`} onClick={() => void run(async () => setData(await bff(`/organization/classes/${managed.id}/courses/${x.id}`, classesSchema, { method: 'DELETE' })))}>
                        <Trash2 aria-hidden="true" />
                        {t.unassignCourse}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-subtle">{t.noClassCourses}</p>
              )}
              {data.courses.length === 0 ? (
                <p className="text-sm text-subtle">{t.noOwnCourses}</p>
              ) : free.length ? (
                <form
                  className="flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (pick)
                      void run(async () => {
                        setData(await bff(`/organization/classes/${managed.id}/courses/${pick}`, classesSchema, { method: 'PUT' }));
                        setPick('');
                      });
                  }}
                >
                  <Label htmlFor="cls-course" className="sr-only">
                    {t.pickCourse}
                  </Label>
                  <NativeSelect id="cls-course" value={pick} onChange={(e) => setPick(e.target.value)} className="h-9 min-w-48 rounded-xl">
                    <NativeSelectOption value="">{t.pickCourse}</NativeSelectOption>
                    {free.map((x) => (
                      <NativeSelectOption key={x.id} value={x.id}>
                        {x.title}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  <Button type="submit" size="sm" disabled={busy || !pick} className="rounded-xl">
                    <Plus aria-hidden="true" />
                    {t.assignCourse}
                  </Button>
                </form>
              ) : null}
            </section>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              className="self-start text-danger"
              onClick={() => {
                if (confirm(t.deleteClassConfirm))
                  void run(async () => {
                    setData(await bff(`/organization/classes/${managed.id}`, classesSchema, { method: 'DELETE' }));
                    manageRef.current?.close();
                  });
              }}
            >
              <Trash2 aria-hidden="true" />
              {t.deleteClass}
            </Button>
          </div>
        ) : null}
      </dialog>
      <dialog ref={linkDlg} aria-labelledby="cls-link-h" className={dlg} onClose={() => {
          setTarget(null);
          setChosen(new Set());
        }}>
        <Dialog id="cls-link-h" title={t.linkStudentTitle} close={() => linkDlg.current?.close()} onSubmit={link} t={t}>
          <p className="text-sm text-subtle">{t.linkStudentHint}</p>
          <Label htmlFor="cls-link" className="sr-only">
            {t.linkStudentPh}
          </Label>
          <Input id="cls-link" value={who} onChange={(e) => setWho(e.target.value)} placeholder={t.linkStudentPh} maxLength={254} autoComplete="off" dir="ltr" className="h-10 rounded-xl" />
          <Button type="submit" disabled={busy || who.trim().length < 3} className="h-10 self-start rounded-xl">
            <Link2 aria-hidden="true" />
            {t.link}
          </Button>
          {alert}
          <h3 className="mt-1 text-sm font-medium">{t.searchResultsTitle}</h3>
          {found === null ? null : found.length === 0 ? (
            <p className="text-sm text-subtle">{who.trim() ? t.searchStudentsEmpty : t.knownStudentsEmpty}</p>
          ) : (
            <ul className="-mx-1 flex max-h-64 flex-col overflow-y-auto">
              {found.map((u) => (
                <li key={u.id}>
                  <Label className="font-normal leading-[inherit] text-[length:inherit] select-auto flex cursor-pointer items-center gap-3 rounded-xl px-1 py-1.5 hover:bg-surface">
                    <input type="checkbox" checked={chosen.has(u.id)} onChange={() => toggle(u.id)} className="size-4 flex-none accent-brand" />
                    <span className="flex size-8 flex-none items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand" aria-hidden="true">
                      {u.displayName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium" dir="auto">
                        {u.displayName}
                      </span>
                      <span className="truncate text-xs text-subtle" dir="ltr">
                        @{u.username}
                      </span>
                    </span>
                    {u.connected ? <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs text-success">{t.yourStudent}</span> : null}
                  </Label>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-subtle">{t.searchStudentsHint}</p>
          <Button type="button" disabled={busy || !chosen.size} onClick={sendRequests} className="h-10 self-start rounded-xl">
            <Send className="rtl:-scale-x-100" aria-hidden="true" />
            {t.sendRequests.replace('{n}', String(chosen.size))}
          </Button>
        </Dialog>
      </dialog>
      <dialog ref={createDlg} aria-labelledby="cls-create-h" className={dlg}>
        <Dialog id="cls-create-h" title={t.createStudentTitle} close={() => createDlg.current?.close()} onSubmit={createStudent} t={t}>
          <p className="text-sm text-subtle">{t.createStudentHint}</p>
          {(['displayName', 'username', 'email'] as const).map((k) => (
            <div key={k} className="flex flex-col gap-1">
              <Label htmlFor={`cls-${k}`}>{t[k]}</Label>
              <Input
                id={`cls-${k}`}
                type={k === 'email' ? 'email' : 'text'}
                required={k !== 'email'}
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
        </Dialog>
      </dialog>
    </div>
  );
}

/** A student's classes: accept or decline requests, leave a class. */
export function MyClassesList({ t, initial }: { t: T; initial: MyClasses }) {
  const [data, setData] = useState(initial);
  const { busy, run, alert } = useRun(t);
  const act = (id: string, accept: boolean) => void run(async () => setData(await bff(accept ? `/me/classes/${id}/accept` : `/me/classes/${id}`, myClassesSchema, { method: accept ? 'POST' : 'DELETE' })));
  if (!data.items.length)
    return (
      <div className="flex flex-col gap-1 rounded-2xl border border-dashed border-line bg-field p-8">
        <p className="font-medium">{t.myClassesEmpty}</p>
        <p className="text-sm text-subtle">{t.myClassesEmptyBody}</p>
      </div>
    );
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {alert}
      <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
        {data.items.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium" dir="auto">
                {c.name}
              </span>
              <span className="truncate text-xs text-subtle" dir="auto">
                {c.organization}
                {c.status === 'pending' ? ` · ${t.pending}` : ''}
              </span>
            </div>
            {c.status === 'pending' ? (
              <>
                <Button type="button" size="sm" disabled={busy} className="rounded-xl" onClick={() => act(c.id, true)}>
                  <Check aria-hidden="true" />
                  {t.accept}
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={busy} className="rounded-xl" onClick={() => act(c.id, false)}>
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
                  if (confirm(t.leaveClassConfirm)) act(c.id, false);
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

/** Student home: pending class requests from organizations, answered in place. */
export function ClassInviteBanner({ t, initial }: { t: T; initial: MyClasses }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, run, alert } = useRun(t);
  const pending = data.items.filter((c) => c.status === 'pending');
  if (!pending.length && !notice) return null;
  const answer = (c: MyClasses['items'][number], accept: boolean) =>
    void run(async () => {
      setData(await bff(accept ? `/me/classes/${c.id}/accept` : `/me/classes/${c.id}`, myClassesSchema, { method: accept ? 'POST' : 'DELETE' }));
      setNotice((accept ? t.joined : t.declined).replace('{name}', `${c.organization} · ${c.name}`));
      if (accept) router.refresh(); // the class's courses now show in "My learning"
    });
  return (
    <section aria-label={t.classInvitesTitle} className="mb-6 flex flex-col gap-2">
      {alert}
      {notice ? (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-success/20 bg-success-soft px-3 py-2 text-sm text-success">
          <Check className="size-4 flex-none" aria-hidden="true" />
          {notice}
        </p>
      ) : null}
      {pending.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel">
          <span className="flex size-10 flex-none items-center justify-center rounded-xl bg-brand-soft text-brand" aria-hidden="true">
            <Users className="size-5" />
          </span>
          <p className="min-w-0 flex-1 text-sm">
            <strong className="font-semibold" dir="auto">
              {c.organization}
            </strong>{' '}
            {t.classInvitedYou.replace('{class}', c.name)}
          </p>
          <Button type="button" size="sm" disabled={busy} className="rounded-xl" onClick={() => answer(c, true)}>
            <Check aria-hidden="true" />
            {t.accept}
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} className="rounded-xl" onClick={() => answer(c, false)}>
            <X aria-hidden="true" />
            {t.decline}
          </Button>
        </div>
      ))}
    </section>
  );
}
