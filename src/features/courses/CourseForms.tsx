'use client';

import { Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { CourseAudienceFields } from './AudienceFields';
import { bff, ClientApiError } from './client-api';
import { courseSchema, courseUpdateSchema, jobSchema, type Course } from './types';

type T = Dictionary['courses'];
export const errText = (t: T, e: unknown) => {
  const code = e instanceof ClientApiError ? e.code : 'UNKNOWN';
  return (t.errors as Record<string, string>)[code] ?? t.errors.UNKNOWN;
};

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
  const [v, setV] = useState({ title: course.title, language: course.language, description: course.description, audience: course.audience });
  // Generated sections made with earlier settings, collected across autosaves until regenerated.
  const [stale, setStale] = useState<ReadonlyMap<string, string>>(new Map());
  const [regen, setRegen] = useState<'idle' | 'busy' | 'done'>('idle');
  const [regenCount, setRegenCount] = useState(0);
  const state = useAutosave(v, async (x) => {
    if (x.title.trim().length < 2) throw new Error('invalid');
    // Courses from before audience settings can still save other fields until an audience is entered.
    const { audience, ...rest } = x;
    const body = audience.targetAudience.trim().length >= 3 ? x : rest;
    const res = await bff(`/courses/${course.id}`, courseUpdateSchema, { method: 'PATCH', body });
    if (res.affectedSections.length) {
      setStale((m) => new Map([...m, ...res.affectedSections.map((a) => [a.id, a.title] as const)]));
      setRegen('idle');
    }
    router.refresh();
  });
  async function regenerate() {
    const ids = [...stale.keys()];
    if (!ids.length || !confirm(t.aud.confirmRegenerate.replace('{n}', String(ids.length)))) return;
    setRegen('busy');
    let started = 0;
    for (const id of ids) {
      try {
        await bff(`/sections/${id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `aud-${id}-${Date.now()}` } });
        started++;
      } catch {
        // ponytail: a section that can't regenerate (e.g. no topic) stays listed for the teacher to open.
        continue;
      }
      setStale((m) => {
        const n = new Map(m);
        n.delete(id);
        return n;
      });
    }
    setRegenCount(started);
    setRegen('done');
    router.refresh();
  }
  return (
    // Two columns on wide panels so the settings fit without scrolling.
    <div className="grid max-w-5xl gap-x-8 gap-y-4 xl:grid-cols-2">
      <div className="flex flex-col gap-4">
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
      <div className="flex flex-col gap-4">
        <CourseAudienceFields
          t={t}
          idPrefix="s-aud"
          value={v.audience}
          onChange={(audience) => setV((cur) => ({ ...cur, audience }))}
          context={{ title: v.title, description: v.description }}
          // Settings already have a language: the suggestion never switches it silently.
          onLanguage={() => undefined}
        />
        {stale.size ? (
          <div role="status" className="flex flex-col gap-2 rounded-xl border border-amber/40 bg-amber-soft px-3 py-2.5 text-sm text-[#7A4E06]">
            <p className="flex items-start gap-2">
              <RefreshCw className="mt-0.5 size-4 flex-none" aria-hidden="true" />
              <span>
                {t.aud.affected.replace('{n}', String(stale.size))}
                <span className="block" dir="auto">
                  {[...stale.values()].map((x) => x || t.untitledSection).join(' · ')}
                </span>
              </span>
            </p>
            <Button type="button" size="sm" disabled={regen === 'busy'} onClick={() => void regenerate()} className="self-start rounded-xl">
              {regen === 'busy' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
              {t.aud.regenerateAffected}
            </Button>
          </div>
        ) : null}
        {regen === 'done' && regenCount ? (
          <p role="status" className="text-sm text-subtle">
            {t.aud.regenerated.replace('{n}', String(regenCount))}
          </p>
        ) : null}
      </div>
    </div>
  );
}
