'use client';

import { Check, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { MicButton } from '@/features/courses/Dictation';
import type { Dictionary } from '@/i18n/get-dictionary';
import type { QuestionType, TeacherQuestion } from './schemas';
import { Label } from '@/components/ui/label';

type T = Dictionary['exams'];
const field = 'rounded-xl bg-white text-[14px] dark:bg-panel';

/** The body the backend's questionInput accepts; it validates everything again. */
export type QuestionBody =
  | { type: 'free_text'; prompt: string; marks: number; expectedAnswer: string; rubric: string; topic: string; lessonId: string | null }
  | { type: 'multiple_choice'; prompt: string; marks: number; options: string[]; correctIndex: number; topic: string; lessonId: string | null }
  | { type: 'matching'; prompt: string; marks: number; pairs: { left: string; right: string }[]; topic: string; lessonId: string | null };

/** Empty option rows are dropped; the correct option keeps pointing at the same text. */
export function choice(options: string[], correct: number) {
  const kept = options.map((text, i) => ({ text: text.trim(), i })).filter((o) => o.text);
  return { options: kept.map((o) => o.text), correctIndex: Math.max(0, kept.findIndex((o) => o.i === correct)) };
}

/** One question: its prompt, marks, answer key and optional lesson/topic tag. Used in the builder chat and on the exam page. */
export function QuestionForm({ t, type, initial, lessons, maxMarks, busy, onSubmit, onCancel }: { t: T; type: QuestionType; initial?: TeacherQuestion; lessons: { id: string; title: string }[]; /** Marks this question may carry: what the exam's grade has left for it. */ maxMarks: number; busy: boolean; onSubmit: (b: QuestionBody) => void; onCancel: () => void }) {
  const [prompt, setPrompt] = useState(initial?.prompt ?? '');
  const [mark, setMark] = useState(String(initial?.marks ?? Math.max(1, Math.min(maxMarks, 10))));
  const [topic, setTopic] = useState(initial?.topic ?? '');
  const [lessonId, setLessonId] = useState(initial?.lessonId ?? '');
  const [options, setOptions] = useState(initial?.options?.map((o) => o.text) ?? ['', '', '']);
  const [correct, setCorrect] = useState(Math.max(0, initial?.options?.findIndex((o) => o.id === initial.correctOptionId) ?? 0));
  const [pairs, setPairs] = useState(initial?.pairs ?? [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }]);
  const [expected, setExpected] = useState(initial?.expectedAnswer ?? '');
  const [rubric, setRubric] = useState(initial?.rubric ?? '');
  const n = Number(mark);
  const opts = options.map((o) => o.trim());
  const ok =
    prompt.trim().length > 0 &&
    Number.isInteger(n) &&
    n >= 1 &&
    n <= maxMarks &&
    (type === 'free_text' ? expected.trim().length > 0 : type === 'multiple_choice' ? opts.filter(Boolean).length >= 2 && Boolean(opts[correct]) : pairs.filter((p) => p.left.trim() && p.right.trim()).length >= 2);

  function submit() {
    const base = { prompt: prompt.trim(), marks: n, topic: topic.trim(), lessonId: lessonId || null };
    if (type === 'free_text') return onSubmit({ type, ...base, expectedAnswer: expected.trim(), rubric: rubric.trim() });
    if (type === 'multiple_choice') {
      return onSubmit({ type, ...base, ...choice(opts, correct) });
    }
    onSubmit({ type, ...base, pairs: pairs.map((p) => ({ left: p.left.trim(), right: p.right.trim() })).filter((p) => p.left && p.right) });
  }

  const id = initial?.id ?? `new-${type}`;
  return (
    <form
      className="flex flex-col gap-2.5 rounded-xl border border-line bg-panel p-3 text-[14px]"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok && !busy) submit();
      }}
    >
      <p className="text-xs font-medium text-subtle">{t.types[type]}</p>
      <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.prompt}</span>
        <span className="relative block">
          <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} maxLength={4000} required dir="auto" className={`${field} pe-12`} />
          <MicButton labels={t.mic} disabled={busy} onText={(x) => setPrompt((c) => (c ? `${c} ${x}` : x))} className="absolute end-2 bottom-2 size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />
        </span>
      </Label>

      {type === 'multiple_choice' ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs text-ink-muted">{t.optionsLegend}</legend>
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="radio" name={`correct-${id}`} className="size-4 flex-none accent-brand" checked={correct === i} onChange={() => setCorrect(i)} aria-label={t.markCorrect.replace('{n}', String(i + 1))} />
              <Input value={o} onChange={(e) => setOptions((x) => x.map((v, j) => (j === i ? e.target.value : v)))} maxLength={300} dir="auto" aria-label={t.optionN.replace('{n}', String(i + 1))} className={`h-9 ${field}`} />
              <Button type="button" variant="ghost" size="icon-sm" disabled={options.length <= 2} aria-label={t.remove} onClick={() => { setOptions((x) => x.filter((_, j) => j !== i)); setCorrect((c) => (c === i ? 0 : c > i ? c - 1 : c)); }}>
                <X aria-hidden="true" />
              </Button>
            </div>
          ))}
          {options.length < 6 ? (
            <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setOptions((x) => [...x, ''])}>
              <Plus aria-hidden="true" />
              {t.addOption}
            </Button>
          ) : null}
        </fieldset>
      ) : null}

      {type === 'matching' ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs text-ink-muted">{t.pairsLegend}</legend>
          {pairs.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input value={p.left} onChange={(e) => setPairs((x) => x.map((v, j) => (j === i ? { ...v, left: e.target.value } : v)))} maxLength={200} dir="auto" aria-label={t.leftN.replace('{n}', String(i + 1))} className={`h-9 ${field}`} />
              <Input value={p.right} onChange={(e) => setPairs((x) => x.map((v, j) => (j === i ? { ...v, right: e.target.value } : v)))} maxLength={200} dir="auto" aria-label={t.rightN.replace('{n}', String(i + 1))} className={`h-9 ${field}`} />
              <Button type="button" variant="ghost" size="icon-sm" disabled={pairs.length <= 2} aria-label={t.remove} onClick={() => setPairs((x) => x.filter((_, j) => j !== i))}>
                <X aria-hidden="true" />
              </Button>
            </div>
          ))}
          {pairs.length < 8 ? (
            <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setPairs((x) => [...x, { left: '', right: '' }])}>
              <Plus aria-hidden="true" />
              {t.addPair}
            </Button>
          ) : null}
        </fieldset>
      ) : null}

      {type === 'free_text' ? (
        <>
          <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex flex-col gap-1">
            <span className="text-xs text-ink-muted">{t.expected}</span>
            <span className="relative block">
              <Textarea value={expected} onChange={(e) => setExpected(e.target.value)} rows={2} maxLength={4000} required dir="auto" className={`${field} pe-12`} />
              <MicButton labels={t.mic} disabled={busy} onText={(x) => setExpected((c) => (c ? `${c} ${x}` : x))} className="absolute end-2 bottom-2 size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />
            </span>
          </Label>
          <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex flex-col gap-1">
            <span className="text-xs text-ink-muted">{t.rubric}</span>
            <span className="relative block">
              <Textarea value={rubric} onChange={(e) => setRubric(e.target.value)} rows={2} maxLength={4000} dir="auto" placeholder={t.rubricPh} className={`${field} pe-12`} />
              <MicButton labels={t.mic} disabled={busy} onText={(x) => setRubric((c) => (c ? `${c} ${x}` : x))} className="absolute end-2 bottom-2 size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />
            </span>
          </Label>
        </>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t.marks}</span>
          <Input type="number" inputMode="numeric" min={1} max={Math.max(1, maxMarks)} step={1} value={mark} onChange={(e) => setMark(e.target.value)} required aria-invalid={n > maxMarks} aria-describedby={`${id}-marks-left`} className={`h-9 w-24 ${field}`} />
          <span id={`${id}-marks-left`} className={n > maxMarks || maxMarks < 1 ? 'text-xs text-danger' : 'text-xs text-subtle'}>
            {maxMarks < 1 ? t.noMarksLeft : t.marksLeft.replace('{n}', String(maxMarks))}
          </span>
        </Label>
        <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex min-w-32 flex-1 flex-col gap-1">
          <span className="text-xs text-ink-muted">{t.topic}</span>
          <Input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} dir="auto" placeholder={t.topicPh} className={`h-9 ${field}`} />
        </Label>
        {lessons.length ? (
          <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex min-w-32 flex-1 flex-col gap-1">
            <span className="text-xs text-ink-muted">{t.lesson}</span>
            <NativeSelect value={lessonId} onChange={(e) => setLessonId(e.target.value)} className={`h-9 w-full ${field}`}>
              <NativeSelectOption value="">{t.noLesson}</NativeSelectOption>
              {lessons.map((l) => (
                <NativeSelectOption key={l.id} value={l.id}>
                  {l.title}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Label>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !ok} className="rounded-full">
          <Check aria-hidden="true" />
          {initial ? t.saveQuestion : t.addQuestion}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} className="rounded-full" onClick={onCancel}>
          {initial ? <X aria-hidden="true" /> : <Trash2 aria-hidden="true" />}
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
