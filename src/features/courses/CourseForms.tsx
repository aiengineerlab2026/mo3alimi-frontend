'use client';

import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { FormAlert } from '@/components/form-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, ClientApiError } from './client-api';
import { courseSchema, type Course } from './types';

type T = Dictionary['courses'];
export const errText = (t: T, e: unknown) => {
  const code = e instanceof ClientApiError ? e.code : 'UNKNOWN';
  return (t.errors as Record<string, string>)[code] ?? t.errors.UNKNOWN;
};

/** `next` picks where to go after creating (default: the course page). */
export function CreateCourseForm({ t, lang, next }: { t: T; lang: 'ar' | 'en'; next?: (courseId: string) => string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex max-w-xl flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setPending(true);
        setError(null);
        try {
          const c = await bff('/courses', courseSchema, { method: 'POST', body: { title: fd.get('title'), language: fd.get('language'), description: fd.get('description') ?? '' } });
          router.push(next ? next(c.id) : `/${lang}/teacher/courses/${c.id}`);
        } catch (err) {
          setError(errText(t, err));
          setPending(false);
        }
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="c-title">{t.title}</Label>
        <Input id="c-title" name="title" required minLength={2} maxLength={160} placeholder={t.titlePh} className="h-11 rounded-xl" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="c-lang">{t.language}</Label>
        <NativeSelect id="c-lang" name="language" defaultValue={lang} className="h-11 rounded-xl">
          <NativeSelectOption value="ar">{t.arabic}</NativeSelectOption>
          <NativeSelectOption value="en">{t.english}</NativeSelectOption>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="c-desc">{t.description}</Label>
        <Textarea id="c-desc" name="description" maxLength={2000} rows={3} placeholder={t.descriptionPh} className="rounded-xl" />
      </div>
      <Button type="submit" disabled={pending} className="h-11 self-start rounded-xl px-5 shadow-brand">
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
        {pending ? t.creating : t.create}
      </Button>
    </form>
  );
}

/** Debounced autosave helper: returns a save state for an "idle/saving/saved/error" indicator. */
export function useAutosave<V>(value: V, save: (v: V) => Promise<void>, delay = 700) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const first = useRef(true);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const h = setTimeout(() => {
      setState('saving');
      saveRef.current(value).then(
        () => {
          setState('saved');
        },
        () => {
          setState('error');
        },
      );
    }, delay);
    return () => {
      clearTimeout(h);
    };
  }, [value, delay]);
  return state;
}

export function SaveState({ t, state }: { t: T; state: 'idle' | 'saving' | 'saved' | 'error' }) {
  if (state === 'idle') return null;
  return (
    <span role="status" className={state === 'error' ? 'text-xs text-danger' : 'text-xs text-subtle'}>
      {state === 'saving' ? t.saving : state === 'saved' ? t.saved : t.saveFailed}
    </span>
  );
}

export function CourseSettingsForm({ t, lang, course }: { t: T; lang: 'ar' | 'en'; course: Course }) {
  const router = useRouter();
  const [v, setV] = useState({ title: course.title, language: course.language, description: course.description });
  const state = useAutosave(v, async (x) => {
    if (x.title.trim().length < 2) throw new Error('invalid');
    await bff(`/courses/${course.id}`, courseSchema, { method: 'PATCH', body: x });
    router.refresh();
  });
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-semibold">{t.settings}</h2>
        <SaveState t={t} state={state} />
      </div>
      <p className="text-sm text-subtle">{t.autosaved}</p>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="s-title">{t.title}</Label>
        <Input id="s-title" value={v.title} maxLength={160} onChange={(e) => setV({ ...v, title: e.target.value })} className="h-11 rounded-xl" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="s-lang">{t.language}</Label>
        <NativeSelect id="s-lang" value={v.language} onChange={(e) => setV({ ...v, language: e.target.value as 'ar' | 'en' })} className="h-11 rounded-xl">
          <NativeSelectOption value="ar">{t.arabic}</NativeSelectOption>
          <NativeSelectOption value="en">{t.english}</NativeSelectOption>
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="s-desc">{t.description}</Label>
        <Textarea id="s-desc" value={v.description} maxLength={2000} rows={4} onChange={(e) => setV({ ...v, description: e.target.value })} className="rounded-xl" />
      </div>
      <Button
        type="button"
        variant="outline"
        className="mt-4 self-start rounded-xl border-danger/30 text-danger hover:bg-danger-soft hover:text-danger"
        onClick={async () => {
          if (!confirm(t.confirmDelete)) return;
          await bff(`/courses/${course.id}`, courseSchema.optional(), { method: 'DELETE' });
          router.push(`/${lang}/teacher/courses`);
        }}
      >
        <Trash2 aria-hidden="true" />
        {t.deleteCourse}
      </Button>
    </div>
  );
}
