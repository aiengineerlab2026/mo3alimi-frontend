'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Logo } from '@/components/brand/Logo';
import { ChatMessage } from '@/components/chat-message';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { COMPOSER_MIC, COMPOSER_PILL, COMPOSER_SEND, COMPOSER_TEXT } from '@/features/chat/composer-pill';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, ClientApiError } from './client-api';
import { errText } from './CourseForms';
import { MicButton } from './Dictation';
import { assessmentSchema, courseSchema, jobSchema, lessonDetailSchema, lessonSchema } from './types';

const courseView = z.object({
  kind: z.enum(['ask', 'ready']),
  reply: z.string(),
  course: z.object({ title: z.string(), language: z.enum(['ar', 'en']), description: z.string(), grade: z.string(), audience: z.object({ targetAudience: z.string() }) }).nullable(),
});
const lessonView = z.object({
  kind: z.enum(['ask', 'ready']),
  reply: z.string(),
  lesson: z.object({ title: z.string(), description: z.string(), targetAudience: z.string(), teacherStory: z.string(), autoAssessment: z.boolean() }).nullable(),
});
interface Line {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  at: number;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Course or lesson creation as a conversation: the teacher describes it, the AI asks for whatever required
 * attribute is missing, then the normal create endpoints run (the backend validates them as for the forms).
 */
export function BuilderChat({ t, chat, lang, courseId }: { t: Dictionary['courses']; chat: Dictionary['chat']; lang: 'ar' | 'en'; courseId?: string }) {
  const router = useRouter();
  const c = t.cbuild;
  const [lines, setLines] = useState<Line[]>(() => (courseId ? [] : [{ id: 1, role: 'assistant', text: c.chatCourseHello, at: Date.now() }]));
  const [input, setInput] = useState('');
  const [waiting, setWaiting] = useState<string | null>(null);
  const nextId = useRef(2);
  const composer = useRef<HTMLTextAreaElement>(null);
  const scroller = useStickChatToEnd(`${lines.length}|${waiting ? 1 : 0}`);
  useEffect(() => {
    if (!waiting) composer.current?.focus();
  }, [waiting]);
  const say = (role: Line['role'], text: string) => setLines((m) => [...m, { id: nextId.current++, role, text, at: Date.now() }]);

  async function createCourse(body: NonNullable<z.infer<typeof courseView>['course']>) {
    setWaiting(c.creating);
    // Same defaults as the form when no image is uploaded: AI draws the logo and banner.
    const course = await bff('/courses', courseSchema, { method: 'POST', body: { ...body, certificate: 'classic', aiLogo: true, aiBanner: true } });
    router.push(`/${lang}/teacher/courses/${course.id}/lessons/new`);
  }

  async function createLesson(id: string, v: NonNullable<z.infer<typeof lessonView>['lesson']>) {
    setWaiting(c.chatLessonCreating);
    const lesson = await bff(`/courses/${id}/lessons`, lessonSchema, {
      method: 'POST',
      body: { ...(v.title && { title: v.title }), targetAudience: v.targetAudience, description: v.description, teacherStory: v.teacherStory },
    });
    await bff(`/lessons/${lesson.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `gen-${lesson.id}` } });
    if (!v.autoAssessment) {
      return router.push(`/${lang}/teacher/courses/${id}/lessons/${lesson.id}`);
    }
    for (let i = 0; ; i++) {
      const d = await bff(`/lessons/${lesson.id}`, lessonDetailSchema);
      if (d.lesson.status === 'review' || d.lesson.status === 'ready') break;
      if (d.lesson.status === 'failed') throw new ClientApiError(502, d.lesson.lastError ?? 'UNKNOWN');
      if (i >= 240) throw new ClientApiError(504, 'AI_TIMEOUT');
      await sleep(2000);
    }
    const a = await bff(`/lessons/${lesson.id}/assessments/generate`, assessmentSchema, { method: 'POST', body: { instructions: (v.description || v.title).slice(0, 4000) }, headers: { 'idempotency-key': `asm-${lesson.id}` } });
    return router.push(`/${lang}/teacher/courses/${id}/assessments/${a.id}`);
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || waiting) return;
    setInput('');
    say('user', text);
    // The greeting (course chat only) is ours, not the model's: it stays out so the server only sees the real exchange.
    const messages = [...lines.slice(courseId ? 0 : 1), { role: 'user' as const, text }].slice(-16).map((m) => ({ role: m.role, content: m.text.slice(0, 4000) }));
    let stage: 'read' | 'create' = 'read';
    setWaiting(c.chatReading);
    try {
      if (courseId) {
        const r = await bff(`/courses/${courseId}/lesson-builder`, lessonView, { method: 'POST', body: { messages, language: lang } });
        if (r.reply) say('assistant', r.reply);
        if (r.kind === 'ready' && r.lesson) {
          stage = 'create';
          await createLesson(courseId, r.lesson);
        }
      } else {
        const r = await bff('/courses/builder', courseView, { method: 'POST', body: { messages, language: lang } });
        if (r.reply) say('assistant', r.reply);
        if (r.kind === 'ready' && r.course) {
          stage = 'create';
          await createCourse(r.course);
        }
      }
    } catch (e) {
      const known = e instanceof ClientApiError && e.code in t.errors && e.code !== 'UNKNOWN';
      say('assistant', known || stage === 'read' ? errText(t, e) : courseId ? c.chatLessonFailed : c.failed);
    } finally {
      setWaiting(null);
    }
  }

  const placeholder = courseId ? c.chatLessonPh : c.chatCoursePh;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8" aria-live="polite">
        <div className="flex flex-col gap-4">
          {lines.map((m) =>
            m.role === 'user' ? (
              <ChatMessage key={m.id} from="user" at={m.at} className="whitespace-pre-wrap">
                <span dir="auto">{m.text}</span>
              </ChatMessage>
            ) : (
              <ChatMessage key={m.id} from="assistant" name={chat.assistant} at={m.at} bubble={false}>
                <p className="m3-prose w-full rounded-2xl rounded-se-sm border border-line bg-white px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-panel" dir="auto">
                  {m.text}
                </p>
              </ChatMessage>
            ),
          )}
          {waiting ? <ThinkingStatus label={waiting} /> : null}
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="m-3 mt-1"
      >
        <Label className="sr-only" htmlFor="m3-builder-composer">
          {placeholder}
        </Label>
        <div className={COMPOSER_PILL}>
          <Textarea
            id="m3-builder-composer"
            ref={composer}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => submitOnEnter(e, () => void send(input))}
            enterKeyHint="send"
            rows={1}
            maxLength={4000}
            disabled={Boolean(waiting)}
            placeholder={placeholder}
            className={COMPOSER_TEXT}
          />
          <MicButton
            labels={{ dictate: chat.dictate, stop: chat.stopDictation, denied: chat.micDenied, error: chat.micError }}
            disabled={Boolean(waiting)}
            onText={(said) => setInput((v) => (v.trim() ? `${v.trimEnd()} ${said}` : said))}
            className={COMPOSER_MIC}
          />
          <Button type="submit" size="icon" disabled={Boolean(waiting) || !input.trim()} aria-label={chat.send} title={chat.send} className={COMPOSER_SEND}>
            <Icon name="send" size={18} />
          </Button>
        </div>
      </form>
    </div>
  );
}
