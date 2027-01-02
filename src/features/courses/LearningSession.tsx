'use client';

import { ArrowRight, Award, Check, MessageSquareText, ChevronDown, ClipboardCheck, Dumbbell, Gauge, GraduationCap, Layers, Lightbulb, ListChecks, ListOrdered, Loader2, LogOut, Pause, Play, RefreshCw, RotateCcw, Send, SkipForward, Square, ThumbsDown, ThumbsUp, Volume2, VolumeX, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { z } from 'zod';
import { cn } from 'cn';
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ChatMessage } from '@/components/chat-message';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff } from './client-api';
import { companionShowsVisual, playCompanion, setCompanion, setCompanionHighlight, setCompanionVideo, showCompanionPicture, showCompanionVisual, type CompanionPicture, type VideoEvent } from './companion-view';
import { materialFor, once, splitAtCues } from './lesson-sync';
import { readingOffset, spokenFromShown, wordEnd } from './lesson-text';
import { Markdown } from './Markdown';
import { useNarrator } from './narration';
import { AddToNotesButton } from './LessonNotes';
import { useLearnerView } from '@/lib/notes-allowed';
import { clipLessonNote, clipPartNote, partClip } from './lesson-notes';
import { learningSessionSchema, type LearningSession as Session } from './types';

/** The learner's exams (the backend lists only ones they may take), to show those of the lesson being learned. */
const lessonExamsSchema = z.object({ items: z.array(z.object({ id: z.uuid(), title: z.string(), lessonId: z.uuid().nullable().catch(null), open: z.boolean() })) });

type Msg = Session['messages'][number];
const RATES = [0.75, 1, 1.25, 1.5] as const;
const TOOL = 'flex size-[34px] flex-none items-center justify-center rounded-[10px] border border-[#E2E6EC] bg-white text-ink-muted hover:bg-surface dark:border-line dark:bg-panel [&_svg]:size-4';
type Action = 'message' | 'understood' | 'again' | 'skip' | 'video_continue' | 'video_skip';

/**
 * Student-style lesson with the live tutor: one part at a time, free chat, narration and synced material.
 * Previews use the same engine as students; future parts and answer keys never reach the browser.
 * With `part`, only that part is previewed, from a clean session.
 */
/** How long a part's chart stays on screen from its title before the image/page replaces it. */
const CHART_HOLD_MS = 2000;
/** Pause between the end of one part and the start of the next. */
const PART_GAP_MS = 2000;

export function LearningSession({
  t,
  lessonId,
  source = 'saved',
  part,
  courseId,
  onLesson,
  onExit,
  onWholeLesson,
  onPractice,
  tutor,
}: {
  t: Dictionary['learning'];
  /** A joined course: the tutor speaks under the course owner's name instead of "Mo3alimi". */
  tutor?: string;
  /** Preview: the lesson to preview. */
  lessonId?: string;
  source?: 'draft' | 'saved';
  part?: number;
  /** A joined course: the learner's own session, resumed where they stopped (no restart). */
  courseId?: string;
  /** Called with the lesson being learned, whenever it changes. */
  onLesson?: (lessonId: string) => void;
  onExit: () => void;
  onWholeLesson?: () => void;
  /** Plays a practice exercise the tutor wrote after the lesson (by assignment id), in this same chat panel. */
  onPractice?: (assignmentId: string) => void;
}) {
  useLearnerView(); // notes on, as for a learner, while this session is open
  const [view, setView] = useState<Session | null>(null);
  const [busy, setBusy] = useState(true);
  const lang = usePathname().split('/')[1] === 'ar' ? 'ar' : 'en';
  const [myExams, setMyExams] = useState<z.output<typeof lessonExamsSchema>['items']>([]);
  const learner = view?.kind === 'student';
  // A practice the tutor is still writing: check every 3 s until it can be started.
  const writing = !!view?.messages.some((m) => m.practice?.status === 'writing');
  const viewId = view?.id;
  useEffect(() => {
    if (!writing || !viewId) return;
    const timer = setInterval(() => {
      void bff(`/learning-sessions/${viewId}`, learningSessionSchema).then((v) => setView((cur) => (cur?.id === v.id && cur.status === 'finished' ? v : cur)), () => undefined);
    }, 3000);
    return () => clearInterval(timer);
  }, [writing, viewId]);
  useEffect(() => {
    if (learner) void bff('/me/exams', lessonExamsSchema).then((r) => setMyExams(r.items), () => setMyExams([]));
  }, [learner]);
  const lessonExams = view ? myExams.filter((e) => e.lessonId === view.lesson.id && e.open) : [];
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState('');
  // The learner's message while its turn is in flight, styled like a sent one.
  const [pending, setPending] = useState<{ text: string; at: number } | null>(null);
  const [syllabusOpen, setSyllabusOpen] = useState(false);
  /** The segment being read: `text` is what is spoken, `shown` the same piece as displayed, starting at `base`. */
  const [speaking, setSpeaking] = useState<{ id: string; base: number; shown: string; chars: number; text: string } | null>(null);
  const [paused, setPaused] = useState(false);
  // Read by the narration loop at each segment, so a change applies from the next sentence on.
  const [rate, setRate] = useState<number>(1);
  const rateRef = useRef(1);
  const chatRef = useRef<HTMLTextAreaElement>(null);
  // Gemini TTS clips come from the backend (course-scoped, cached); used only when the session says so.
  // Read per clip, so the voice follows the lesson into the next lesson without being recreated.
  const lessonRef = useRef(lessonId);
  const speechUrl = useCallback(() => `/api/v1/lessons/${lessonRef.current ?? ''}/speech`, []);
  const { get, supported: canSpeak, serverFailed } = useNarrator(speechUrl);
  // Latest request wins: an older response arriving late is ignored.
  const seq = useRef(0);
  const voice = useRef(0);
  /** The part narrated last (`lessonId:partIndex`), to pause when the lesson moves on to another one. */
  const lastPart = useRef<string | null>(null);
  // Pictures the tutor drew for its replies this visit (message id → picture), freed on leave.
  const pictures = useRef(new Map<string, CompanionPicture>());
  useEffect(() => {
    const all = pictures.current;
    return () => {
      for (const p of all.values()) if (p.src) URL.revokeObjectURL(p.src);
    };
  }, []);
  /** Starts drawing the picture a tutor reply asked for; it shows when that reply is read (see showFor). */
  const draw = (sessionId: string, id: string) => {
    if (pictures.current.has(id)) return;
    const set = (p: CompanionPicture) => {
      pictures.current.set(id, p);
      showCompanionPicture(p, true);
    };
    set({ id, src: null, status: 'loading' });
    // One retry after a pause for busy/temporary failures (rate limit, 5xx, network); a 4xx other than 429 is final.
    const attempt = (retry: boolean): Promise<void> =>
      fetch(`/api/v1/learning-sessions/${sessionId}/messages/${id}/illustration`, { method: 'POST', cache: 'no-store' }).then(
        async (res) => {
          if (res.ok && res.headers.get('content-type')?.startsWith('image/')) return set({ id, src: URL.createObjectURL(await res.blob()), status: 'ready' });
          if (retry && (res.status === 429 || res.status >= 500)) return new Promise((r) => setTimeout(r, 4000)).then(() => attempt(false));
          throw new Error(String(res.status));
        },
        (e: unknown) => (retry ? new Promise((r) => setTimeout(r, 4000)).then(() => attempt(false)) : Promise.reject(e)),
      );
    attempt(true).catch(() => set({ id, src: null, status: 'failed' }));
  };
  /** Tutor messages waiting for their server voice: hidden (a loader shows instead) until their audio starts. */
  const [waiting, setWaiting] = useState<ReadonlySet<string>>(() => new Set());
  // Counts what is visible, so the chat follows each message as its voice reveals it.
  const lastShown = view?.messages.filter((m) => !waiting.has(m.id)).at(-1)?.id ?? '';
  const scroller = useStickChatToEnd(`${lastShown}|${pending ? 'p' : ''}|${busy || waiting.size ? 'b' : ''}`);

  const stopVoice = () => {
    voice.current += 1;
    get()?.stop();
    setSpeaking(null);
    setPaused(false);
    // Interrupted: show everything that was still waiting for its voice.
    setWaiting(new Set());
  };

  const reveal = (id: string) =>
    setWaiting((w) => {
      if (!w.has(id)) return w;
      const next = new Set(w);
      next.delete(id);
      return next;
    });

  /** Shows the material a message belongs to (its own diagram mapping, or its part's visuals). */
  const showFor = (m: Msg, s: Session) => {
    const picture = pictures.current.get(m.id);
    if (picture) return showCompanionPicture(picture);
    // A check after the part ("Is that clear?": a later tutor line with no material of its own) keeps the part's
    // image/page on screen, or shows it, instead of jumping back to the chart.
    const opening = s.messages.find((x) => x.role === 'tutor' && x.lessonId === m.lessonId && x.partIndex === m.partIndex)?.id === m.id;
    if (m.role === 'tutor' && !m.highlights && !opening) {
      if (companionShowsVisual()) return;
      const visuals = materialFor(m, s)?.visuals ?? [];
      if (visuals.length) return playCompanion({ diagrams: s.diagrams, focus: null, visuals, highlight: { nodes: [], edges: [] }, progressive: true });
    }
    const mat = materialFor(m, s);
    if (mat) playCompanion({ diagrams: s.diagrams, ...mat, progressive: true });
  };

  /**
   * Reads messages in order. The panel switches to each message's material when its reading starts (not when it
   * arrives), and each cue's elements light up as the sentence that explains them begins: playback events, no timers.
   */
  /** `hide`: new messages wait for their voice; a replay keeps the message on screen. */
  const narrate = async (msgs: Msg[], s: Session, hide = true) => {
    const my = ++voice.current;
    setPaused(false);
    const n = get();
    if (!n?.supported) {
      setWaiting(new Set());
      for (const m of msgs) showFor(m, s);
      return;
    }
    const server = s.voice === 'gemini';
    // With the server voice, text appears together with its audio, never before it.
    setWaiting(new Set(server && hide ? msgs.map((m) => m.id) : []));
    // The voice reads exactly what is written on screen, segment by segment (no separate narration script).
    // A part with both a chart and an image/page: the voice reads the part title with the chart on screen, then the
    // content with the image/page (switched when the content starts playing).
    const steps = msgs
      .flatMap((m) => {
        const segs = splitAtCues(m.text, m.highlights?.cues).map((seg, i) => ({ m, seg, first: i === 0, spoken: spokenFromShown(seg.text), visual: false, hold: false }));
        const mat = materialFor(m, s);
        const opening = s.part && m.partIndex === s.part.index && s.messages.find((x) => x.role === 'tutor' && x.partIndex === m.partIndex)?.id === m.id;
        if (!mat?.focus || !mat.visuals.length || !opening || !s.part?.title.trim()) return segs;
        // The chart lights this part's elements while its title is read, so it shows where the lesson is.
        const title = { m, seg: { start: 0, text: '', highlight: { nodes: mat.focus.nodes, edges: mat.focus.edges } }, first: true, spoken: spokenFromShown(s.part.title), visual: false, hold: true };
        return [title, ...segs.map((x) => ({ ...x, first: false, visual: true }))];
      })
      .filter((x) => x.spoken.trim());
    const opts = { lang: s.language, server };
    // Start generating the first two sentences now; each step then fetches the one after next while it plays.
    for (const x of steps.slice(0, 2)) n.prefetch?.(x.spoken, opts);
    for (const [i, { m, seg, first, spoken, visual, hold }] of steps.entries()) {
      // Moving to another part: a 2 s pause before it is shown and spoken.
      const partKey = `${m.lessonId}:${m.partIndex}`;
      if (lastPart.current && lastPart.current !== partKey) await new Promise((r) => setTimeout(r, PART_GAP_MS));
      if (voice.current !== my) return;
      lastPart.current = partKey;
      let shownAt = Date.now();
      if (voice.current !== my) return;
      // Material and highlight follow what is heard: applied when this segment's audio starts playing (first word
      // event), not when its audio is requested; if the voice fails they still apply once the segment is over.
      const heard = once(() => {
        shownAt = Date.now();
        if (first) showFor(m, s);
        if (seg.highlight) setCompanionHighlight(seg.highlight);
        if (visual) showCompanionVisual();
      });
      const after = steps[i + 2];
      if (after) n.prefetch?.(after.spoken, opts);
      const at = { id: m.id, base: seg.start, shown: seg.text, text: spoken };
      setSpeaking({ ...at, chars: 0 });
      await n.speak(spoken, {
        ...opts,
        rate: rateRef.current,
        onWord: (ci) => {
          if (voice.current !== my) return;
          // First word heard: the audio is ready, show the message and its material.
          heard();
          reveal(m.id);
          setSpeaking({ ...at, chars: wordEnd(spoken, ci) });
        },
      });
      // Shown even if no word event came (e.g. the voice failed).
      if (voice.current === my) {
        heard();
        reveal(m.id);
      }
      // The chart stays at least 2 s after its title starts, so it is seen before the image/page replaces it.
      if (hold && voice.current === my) await new Promise((r) => setTimeout(r, Math.max(0, CHART_HOLD_MS - (Date.now() - shownAt))));
    }
    if (voice.current === my) {
      setSpeaking(null);
      setWaiting(new Set());
    }
  };

  const togglePause = () => {
    const n = get();
    if (!n) return;
    if (paused) n.resume();
    else n.pause();
    setPaused(!paused);
  };

  const nextRate = () => {
    const r = RATES[(RATES.indexOf(rate as (typeof RATES)[number]) + 1) % RATES.length] ?? 1;
    rateRef.current = r;
    setRate(r);
  };

  const replay = (m: Msg) => {
    if (!view) return;
    stopVoice();
    void narrate([m], view, false);
  };

  // Latest session for the video handler, which stays the same function so the player is never re-created.
  const viewRef = useRef<Session | null>(null);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const onVideo = useRef((event: VideoEvent, position: number, duration: number) => {
    const s = viewRef.current;
    const v = s?.part?.video;
    if (!s || !v) return;
    // The tutor never talks over the video.
    if (event === 'play') {
      voice.current += 1;
      get()?.stop();
      setSpeaking(null);
      setWaiting(new Set());
      return;
    }
    void bff(`/learning-sessions/${s.id}/video`, learningSessionSchema, {
      method: 'POST',
      body: { videoId: v.id, position: Math.max(0, position), duration: Math.max(0, duration), event: event === 'pause' ? 'progress' : event },
    }).then(
      (next) => setView((cur) => (cur && cur.version === next.version ? next : cur)),
      () => undefined, // progress is best effort; Continue re-checks on the server
    );
  });
  const stageVideo = view?.videoStage && view.part?.video ? view.part.video : null;
  const stageVideoId = stageVideo?.id ?? null;
  useEffect(() => {
    const v = viewRef.current?.part?.video;
    setCompanionVideo(stageVideoId && v ? { id: v.id, hasCaptions: v.hasCaptions, position: v.position, onEvent: (...a) => onVideo.current(...a) } : null);
  }, [stageVideoId]);

  /** New state from the server: show it, sync the material panel, and read out what the tutor just said. */
  const apply = (next: Session, before: Session | null) => {
    const known = new Set(before?.messages.map((m) => m.id));
    const fresh = next.messages.filter((m) => m.role === 'tutor' && !known.has(m.id));
    lessonRef.current = next.lesson.id;
    if (next.lesson.id !== before?.lesson.id) onLesson?.(next.lesson.id);
    // Drawn in parallel with the voice; only for new replies (history is not redrawn).
    if (before) for (const m of fresh) if (m.illustration) draw(next.id, m.id);
    setView(next);
    // On open, read the tutor's latest turn in full (e.g. the part and its check question), not the older history.
    const lastLearner = next.messages.findLastIndex((m) => m.role === 'learner');
    // A finished lesson opened again shows its last message as it is: no voice replaying "well done".
    const toRead = before ? fresh : next.status === 'finished' ? [] : next.messages.slice(lastLearner + 1).filter((m) => m.role === 'tutor');
    const last = next.messages.findLast((m) => m.role === 'tutor');
    if (toRead.length) void narrate(toRead, next);
    else if (last) showFor(last, next);
  };

  useEffect(() => {
    let alive = true;
    const my = ++seq.current;
    // Every Preview press starts from the beginning instead of resuming an older run; a learner resumes theirs.
    const opening = courseId
      ? bff(`/courses/${courseId}/learn`, learningSessionSchema, { method: 'POST' })
      : bff('/learning-sessions', learningSessionSchema, { method: 'POST', body: { lessonId, source, restart: true, ...(part === undefined ? {} : { part }) } });
    opening.then(
      (v) => {
        if (alive && seq.current === my) apply(v, null);
      },
      () => {
        if (alive && seq.current === my) setError(t.failed);
      },
    ).finally(() => {
      if (alive && seq.current === my) setBusy(false);
    });
    return () => {
      alive = false;
      voice.current += 1;
      get()?.stop();
      setCompanion(null);
    };
    // apply/narrate read refs and setters only; the session restarts when the lesson or source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, source, part, courseId]);

  const restart = async () => {
    if (!confirm(t.restartConfirm)) return;
    stopVoice();
    const my = ++seq.current;
    setBusy(true);
    setError(null);
    try {
      const v = await bff('/learning-sessions', learningSessionSchema, { method: 'POST', body: { lessonId, source, restart: true, ...(part === undefined ? {} : { part }) } });
      if (seq.current === my) apply(v, null);
    } catch {
      if (seq.current === my) setError(t.failed);
    } finally {
      if (seq.current === my) setBusy(false);
    }
  };

  const send = async (action: Action, text?: string) => {
    if (!view || busy || view.status !== 'active') return;
    // The learner is talking: the tutor stops.
    stopVoice();
    const my = ++seq.current;
    const before = view;
    setBusy(true);
    setError(null);
    setPending(text ? { text, at: Date.now() } : null);
    try {
      const v = await bff(`/learning-sessions/${view.id}/turns`, learningSessionSchema, {
        method: 'POST',
        body: { turnId: crypto.randomUUID(), version: view.version, action, ...(text ? { text } : {}) },
      });
      if (seq.current === my) apply(v, before);
    } catch {
      if (seq.current !== my) return;
      setError(t.failed);
      if (action === 'message' && text) setInput(text);
      // A failed or stale turn may still have moved the session: resync.
      const v = await bff(`/learning-sessions/${before.id}`, learningSessionSchema).catch(() => null);
      if (v && seq.current === my) setView(v);
    } finally {
      if (seq.current === my) {
        setBusy(false);
        setPending(null);
      }
    }
  };

  /** After the lesson: more practice or an explanation, as the learner asks for it. */
  const follow = async (text: string) => {
    if (!view || busy || view.status !== 'finished') return;
    stopVoice();
    const my = ++seq.current;
    const before = view;
    setBusy(true);
    setError(null);
    setPending({ text, at: Date.now() });
    try {
      const v = await bff(`/learning-sessions/${view.id}/after`, learningSessionSchema, { method: 'POST', body: { turnId: crypto.randomUUID(), text } });
      if (seq.current === my) apply(v, before);
    } catch {
      if (seq.current !== my) return;
      setError(t.failed);
      setInput(text);
    } finally {
      if (seq.current === my) {
        setBusy(false);
        setPending(null);
      }
    }
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    const text = input.trim();
    if (text && view?.status === 'finished') {
      setInput('');
      void follow(text.slice(0, 2000));
      return;
    }
    if (!text || !view || view.status !== 'active') return;
    if (view.asksUsed >= view.askLimit && !view.part?.question) return;
    setInput('');
    void send('message', text.slice(0, 2000));
  };

  const exit = () => {
    stopVoice();
    setCompanion(null);
    onExit();
  };

  // Loader only while the next voice is being generated, not while a shown message is being read aloud.
  const preparing = waiting.size > 0 && !(speaking && !waiting.has(speaking.id));
  const p = view?.part;
  const progress =
    view && p
      ? t.progress
          .replace('{s}', String(view.lesson.index + 1))
          .replace('{sc}', String(view.lesson.count))
          .replace('{p}', String(p.index + 1))
          .replace('{pc}', String(p.total))
      : '';
  const active = view?.status === 'active';
  const firstTutorId = new Map<number, string>();
  if (view) {
    for (const m of view.messages) {
      if (m.role === 'tutor' && !firstTutorId.has(m.partIndex)) firstTutorId.set(m.partIndex, m.id);
    }
  }
  // The tutor's latest question pauses the lesson: its answer controls show under it until the learner replies.
  const lastMsg = view?.messages.at(-1);
  const ask = active && !view?.videoStage && !busy && !pending && lastMsg?.role === 'tutor' && !waiting.has(lastMsg.id) ? lastMsg.check : null;
  const answer = (text: string) => void send('message', text.slice(0, 2000));
  const asksLeft = view ? Math.max(0, view.askLimit - view.asksUsed) : 0;
  const finished = view?.status === 'finished';
  // Sessions from before the flag existed show it after the last message.
  const certAfter = (view?.messages.findLast((m) => m.finished) ?? view?.messages.at(-1))?.id;
  const canType = finished || (!!active && (asksLeft > 0 || !!p?.question));
  const here = view ? view.syllabus.findIndex((s) => s.id === view.lesson.id) : -1;
  /** Done = before the current part (whole-lesson sessions only; a single-part preview covers just its part). */
  const doneAt = (si: number, pi: number) =>
    view?.scope === 'lesson' && (si < here || (si === here && (!active || (p ? pi < p.index : false))));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none flex-col">
        {/* Preview banner: says plainly this is a student's view and nothing is saved. */}
        <div role="note" className="flex items-center gap-2.5 border-b border-[#F3DDB5] bg-[#FCF1DE] px-[18px] py-3 lg:rounded-t-[var(--radius-panel)] dark:border-amber/30 dark:bg-amber/10">
          <GraduationCap className="size-[18px] flex-none text-[#7A4E06] dark:text-amber" aria-hidden="true" />
          {courseId ? (
            <p className="min-w-0 flex-1 truncate text-[13px] font-medium text-[#7A4E06] dark:text-amber" dir="auto">
              {view?.courseTitle}
            </p>
          ) : (
            <p className="min-w-0 flex-1 text-[13px] font-medium text-[#7A4E06] dark:text-amber" title={t.previewNote}>
              {t.bannerNote}
              <span className="sr-only"> {t.previewNote}</span>
            </p>
          )}
          <Button type="button" onClick={exit} className="h-[34px] flex-none rounded-[10px] bg-[#141A26] px-3 text-white hover:bg-[#141A26]/90 dark:bg-white dark:text-[#141A26]">
            <LogOut className="rtl:-scale-x-100" aria-hidden="true" />
            {t.exit}
          </Button>
        </div>
        <div className="flex items-center gap-2 px-4 pt-3 pb-2">
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="flex min-w-0 gap-1 text-xs text-[#5E6779] dark:text-ink-muted">
              <bdi className="min-w-0 truncate">{view?.lesson.title || t.untitled}</bdi>
              {p ? <span className="flex-none">· {t.partOf.replace('{p}', String(p.index + 1)).replace('{pc}', String(p.total))}</span> : null}
            </p>
            <p className="truncate text-[15px] font-semibold" dir="auto">
              {p?.title ?? '\u00a0'}
            </p>
          </div>
          {speaking ? (
            <>
              <Button type="button" variant="ghost" aria-label={paused ? t.resume : t.pause} title={paused ? t.resume : t.pause} onClick={togglePause} className={TOOL}>
                {paused ? <Play className="rtl:-scale-x-100" aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </Button>
              <Button type="button" variant="ghost" aria-label={t.stop} title={t.stop} onClick={stopVoice} className={TOOL}>
                <Square aria-hidden="true" />
              </Button>
            </>
          ) : null}
          {courseId ? null : (
            <Button type="button" variant="ghost" disabled={busy} aria-label={t.restart} title={t.restart} onClick={() => void restart()} className={TOOL}>
              <RotateCcw aria-hidden="true" />
            </Button>
          )}
          {serverFailed ? (
            <span role="status" title={t.voiceFallback} className="flex h-[30px] flex-none items-center gap-1 rounded-full bg-[#FCF1DE] px-2.5 text-xs font-semibold text-[#7A4E06] [&_svg]:size-3.5">
              <VolumeX aria-hidden="true" />
              <span className="sr-only">{t.voiceFallback}</span>
              <span aria-hidden="true">{t.voiceFallbackShort}</span>
            </span>
          ) : null}
          {canSpeak ? (
            <Button
              type="button"
              variant="ghost"
              aria-label={t.speed.replace('{rate}', `${rate}×`)}
              title={t.speed.replace('{rate}', `${rate}×`)}
              onClick={nextRate}
              className="h-[30px] flex-none gap-1 rounded-full bg-[#F3F5F9] px-2.5 text-xs font-semibold text-ink-muted tabular-nums hover:bg-[#E9EDF3] dark:bg-surface [&_svg]:size-3.5"
            >
              <Gauge aria-hidden="true" />
              {rate}×
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            disabled={!view}
            aria-expanded={syllabusOpen}
            aria-controls="learning-syllabus"
            aria-label={t.syllabus}
            title={t.syllabus}
            onClick={() => setSyllabusOpen((o) => !o)}
            className={cn(TOOL, syllabusOpen && 'border-brand/40 bg-brand-soft text-brand-strong')}
          >
            <ListOrdered aria-hidden="true" />
          </Button>
        </div>
        {view && p ? (
          <progress
            value={p.index + 1}
            max={p.total}
            aria-label={progress}
            title={progress}
            className="mx-4 mb-2 h-[5px] appearance-none overflow-hidden rounded-full bg-[#DCE2EC] [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-[#DCE2EC] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand"
          />
        ) : null}
      </header>

      {syllabusOpen && view ? (
        // Own scroll area, capped, so the panel itself never scrolls.
        <nav id="learning-syllabus" aria-label={t.syllabus} className="mx-4 mb-2 max-h-[40%] flex-none overflow-y-auto rounded-xl border border-line bg-surface p-2">
          <ol className="flex flex-col gap-2">
            {view.syllabus.map((s, si) => {
              const sectionDone = view.status === 'finished' || (view.scope === 'lesson' && si < here);
              return (
                <li key={s.id}>
                  <p className={cn('flex items-center gap-1.5 px-1 text-[13px] font-semibold', si === here ? 'text-ink' : 'text-ink-muted')}>
                    <span className="min-w-0 flex-1 truncate" dir="auto">
                      {si + 1}. {s.title || t.untitled}
                    </span>
                    {sectionDone ? (
                      <span className="flex size-5 flex-none items-center justify-center rounded-full bg-success text-white">
                        <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                        <span className="sr-only">{t.done}</span>
                      </span>
                    ) : null}
                  </p>
                  <ol className="mt-1 flex flex-col gap-0.5">
                    {s.parts.map((title, pi) => {
                      const current = si === here && active && p?.index === pi;
                      const done = doneAt(si, pi);
                      return (
                        <li
                          key={`${s.id}:${pi}`}
                          aria-current={current ? 'step' : undefined}
                          className={cn('flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px]', current ? 'bg-brand-soft font-semibold text-brand-strong' : done ? 'text-ink-muted' : 'text-subtle')}
                        >
                          {current ? (
                            <ChevronDown className="size-3.5 flex-none -rotate-90 rtl:rotate-90" aria-label={t.current} />
                          ) : (
                            <span className="w-3.5 flex-none" aria-hidden="true" />
                          )}
                          <span className="min-w-0 flex-1 truncate" dir="auto">
                            {title}
                          </span>
                          {done ? (
                            <span className="flex size-5 flex-none items-center justify-center rounded-full bg-success text-white">
                              <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                              <span className="sr-only">{t.done}</span>
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ol>
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-6" aria-live="polite">
        <div className="flex flex-col gap-4">
          {view?.messages.filter((m) => !waiting.has(m.id)).map((m) => (
            <Fragment key={m.id}>
            {m.role === 'learner' ? (
              <ChatMessage key={m.id} from="user" at={m.createdAt.getTime()} className="whitespace-pre-wrap">
                <span dir="auto">{m.text}</span>
              </ChatMessage>
            ) : (
              <ChatMessage key={m.id} from="assistant" name={tutor || t.tutor} at={m.createdAt.getTime()} bubble={false}>
                <div className="group/msg min-w-0 rounded-2xl rounded-se-sm border border-line bg-white px-3.5 py-2.5 dark:bg-panel" dir="auto">
                  <Markdown readingAt={speaking?.id === m.id ? speaking.base + readingOffset(speaking.text, speaking.chars, speaking.shown) : undefined}>{m.text}</Markdown>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <AddToNotesButton
                      t={t.notes}
                      onClick={() => {
                        const title = view?.syllabus.find((s) => s.id === m.lessonId)?.parts[m.partIndex] ?? '';
                        const asked = m.check?.kind === 'choice' ? m.check.options : undefined;
                        if (firstTutorId.get(m.partIndex) !== m.id) {
                          // Any later tutor reply: its text (and the options it asked) as a plain note.
                          clipLessonNote({ ...partClip({ title: title || t.tutor, content: m.text, options: asked }), kind: 'note' }, t.notes.added);
                          return;
                        }
                        const here = view?.part?.index === m.partIndex ? view.part : null;
                        clipPartNote(partClip({ title, content: m.text, question: here?.question, options: asked ?? here?.options }), view ? materialFor(m, view)?.visuals[0] : undefined, t.notes.added);
                      }}
                      className="rounded-full text-ink-muted"
                    />
                    {/* Options only once the question has been read out (it appears word by word with the voice). */}
                    {ask && m.id === lastMsg?.id && speaking?.id !== m.id ? (
                      <AnswerControls
                        key={m.id}
                        check={ask}
                        t={t}
                        onAnswer={answer}
                        onClear={(yes) => void send(yes ? 'understood' : 'again', yes ? (ask.kind === 'next' ? t.nextYes : t.clearYes) : t.clearNo)}
                        onChat={canType ? () => chatRef.current?.focus() : undefined}
                      />
                    ) : null}
                    {m.practice ? (
                      m.practice.status === 'ready' && m.practice.assignmentId && onPractice ? (
                        <Button type="button" size="sm" onClick={() => onPractice(m.practice?.assignmentId ?? '')} className="rounded-full">
                          <Dumbbell aria-hidden="true" />
                          {t.startPractice}
                        </Button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                          {m.practice.status === 'writing' ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : null}
                          {m.practice.status === 'writing' ? t.practiceWriting : t.practiceFailed}
                        </span>
                      )
                    ) : null}
                    {!canSpeak || speaking?.id === m.id ? null : (
                      // Faded until hovered on pointer devices; always visible on touch.
                      <Button type="button" variant="ghost" size="xs" onClick={() => replay(m)} className="rounded-full text-ink-muted group-hover/msg:opacity-100 focus-visible:opacity-100 [@media(hover:hover)]:opacity-0">
                        <Volume2 className="rtl:-scale-x-100" aria-hidden="true" />
                        {t.replay}
                      </Button>
                    )}
                  </div>
                </div>
              </ChatMessage>
            )}
            {/* Right after "you finished this lesson", above any follow-up questions. */}
            {courseId && view.status === 'finished' && m.id === certAfter ? (
              <Link href={`/${lang}/certificate/${courseId}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 self-start rounded-2xl border border-amber/40 bg-amber-soft px-4 py-3 font-semibold text-[#7A4E06] hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:text-amber">
                <Award className="size-5" aria-hidden="true" />
                {t.certificate}
                <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            ) : null}
            </Fragment>
          ))}
          {pending ? (
            <ChatMessage from="user" at={pending.at} className="whitespace-pre-wrap">
              <span dir="auto">{pending.text}</span>
            </ChatMessage>
          ) : null}
          {lessonExams.length ? (
            <section className="flex flex-col gap-2" aria-label={t.lessonExams}>
              <h2 className="px-1 text-xs font-semibold tracking-wide text-subtle uppercase">{t.lessonExams}</h2>
              {lessonExams.map((e) => (
                <Link key={e.id} href={`/${lang}/student/exams`} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-3 hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:bg-panel">
                  <span className="flex size-9 flex-none items-center justify-center rounded-xl bg-amber-soft text-[#7A4E06] dark:text-amber">
                    <ClipboardCheck className="size-4.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold" dir="auto">
                    {e.title}
                  </span>
                  <span className="inline-flex flex-none items-center gap-1 text-xs font-medium text-brand">
                    {t.takeExam}
                    <ArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </section>
          ) : null}
          {busy || preparing ? <ThinkingStatus label={tutor ? t.thinkingAs.replace('{name}', tutor) : t.thinking} /> : null}
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
      </div>

      {view ? (
        <div className="flex flex-none flex-col gap-2 px-3 pb-3">
          {active && stageVideo ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={busy || (stageVideo.required && !stageVideo.completed && !stageVideo.failed)} onClick={() => void send('video_continue', t.videoContinue)} className="rounded-full">
                <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
                {t.videoContinue}
              </Button>
              {stageVideo.required ? null : (
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send('video_skip', t.videoSkip)} className="rounded-full border border-line text-ink-muted">
                  <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
                  {t.videoSkip}
                </Button>
              )}
              {stageVideo.required && !stageVideo.completed ? <span className="text-xs text-ink-muted">{stageVideo.failed ? t.videoFailedNote : t.videoRequired}</span> : null}
            </div>
          ) : active ? (
            <div className="flex flex-wrap gap-2">
              {ask ? <span className="self-center text-xs font-medium text-brand">{t.answerToContinue}</span> : null}
              {/* No answer options here: they appear under the question only once it has been asked and read out. */}
              {ask ? null : (
                <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send('understood', t.understood)} className="rounded-full border border-brand-line bg-brand-soft text-brand-strong">
                  <Check aria-hidden="true" />
                  {t.understood}
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send('again', t.again)} className="rounded-full border border-brand-line bg-brand-soft text-brand-strong">
                <RefreshCw aria-hidden="true" />
                {t.again}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send('skip', t.skip)} className="rounded-full border border-line text-ink-muted">
                <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
                {t.skip}
              </Button>
              <span className="self-center text-xs text-ink-muted">
                {asksLeft > 0 ? t.asksLeft.replace('{n}', String(asksLeft)) : t.asksNone}
              </span>
            </div>
          ) : courseId && learner ? (
            <div className="flex flex-wrap gap-2">
              {/* Spelled out: a .map here makes the React compiler flag follow()'s Date.now() as a render call. */}
              <Button type="button" variant="ghost" size="sm" disabled={busy} className="rounded-full border border-brand-line bg-brand-soft text-brand-strong" onClick={() => void follow(t.morePractice)}>
                <Dumbbell aria-hidden="true" />
                {t.morePractice}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} className="rounded-full border border-brand-line bg-brand-soft text-brand-strong" onClick={() => void follow(t.coursePractice)}>
                <Layers aria-hidden="true" />
                {t.coursePractice}
              </Button>
              <Button type="button" variant="ghost" size="sm" disabled={busy} className="rounded-full border border-brand-line bg-brand-soft text-brand-strong" onClick={() => void follow(t.explainMore)}>
                <Lightbulb aria-hidden="true" />
                {t.explainMore}
              </Button>
              <Link href={`/${lang}/exercises`} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'rounded-full border border-line text-ink-muted')}>
                <ListChecks aria-hidden="true" />
                {t.myExercises}
              </Link>
            </div>
          ) : courseId ? null : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => void restart()} disabled={busy} className="rounded-xl">
                <RotateCcw aria-hidden="true" />
                {view.scope === 'part' ? t.partAgain : t.again2}
              </Button>
              {view.scope === 'part' && onWholeLesson ? (
                <Button type="button" variant="outline" onClick={onWholeLesson} disabled={busy} className="rounded-xl">
                  <GraduationCap aria-hidden="true" />
                  {t.wholeLesson}
                </Button>
              ) : null}
            </div>
          )}
          <form onSubmit={submit} className="flex items-end gap-2 rounded-2xl border border-line bg-white p-2 shadow-card dark:bg-panel">
            <Textarea
              ref={chatRef}
              value={input}
              rows={1}
              maxLength={2000}
              disabled={!canType}
              placeholder={finished ? t.afterPh : canType ? t.inputPh : t.asksNone}
              aria-label={finished ? t.afterPh : canType ? t.inputPh : t.asksNone}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, () => submit())}
              className="max-h-[200px] min-h-0 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
            />
            <Button type="submit" size="icon-lg" disabled={busy || !canType || !input.trim()} aria-label={t.send} className="rounded-full disabled:opacity-40">
              <Icon name="send" size={18} />
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

/** Answers the tutor's question in place: options, Yes/No, or a short text box, so the learner never hunts for the chat input. */
/** `onChat`: the "Answer in chat" pill, under every question, moves to the chat box for a free answer. */
function AnswerControls({ check, t, onAnswer, onClear, onChat }: { check: NonNullable<Session['messages'][number]['check']>; t: Dictionary['learning']; onAnswer: (text: string) => void; onClear: (yes: boolean) => void; onChat?: () => void }) {
  const [text, setText] = useState('');
  const pill = 'h-auto max-w-full rounded-full py-1.5 whitespace-normal';
  return (
    <div role="group" aria-label={t.answerGroup} className="mt-1.5 flex w-full flex-col gap-2 border-t border-line-soft pt-2.5">
      {check.kind === 'choice' ? (
        <div className="flex flex-col items-start gap-1.5">
          {check.options.map((o, j) => {
            const letter = String.fromCharCode(65 + j);
            return (
              <Button key={o.id} type="button" variant="outline" size="sm" onClick={() => onAnswer(`${letter}) ${o.text}`)} className={`${pill} justify-start text-start`}>
                <span className="flex size-5 flex-none items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand">{letter}</span>
                <span className="min-w-0" dir="auto">
                  {o.text}
                </span>
              </Button>
            );
          })}
        </div>
      ) : check.kind === 'next' ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => onClear(true)} className="rounded-full">
            <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
            {t.nextYes}
          </Button>
          {onChat ? (
            <Button type="button" variant="outline" size="sm" onClick={onChat} className="rounded-full">
              <MessageSquareText aria-hidden="true" />
              {t.nextNo}
            </Button>
          ) : null}
        </div>
      ) : check.kind === 'yes_no' || check.kind === 'clear' ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => (check.kind === 'clear' ? onClear(true) : onAnswer(t.yes))} className="rounded-full">
            <ThumbsUp aria-hidden="true" />
            {check.kind === 'clear' ? t.clearYes : t.yes}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => (check.kind === 'clear' ? onClear(false) : onAnswer(t.no))} className="rounded-full">
            {check.kind === 'clear' ? <ThumbsDown aria-hidden="true" /> : <X aria-hidden="true" />}
            {check.kind === 'clear' ? t.clearNo : t.no}
          </Button>
        </div>
      ) : (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) onAnswer(text.trim());
          }}
        >
          <Input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={t.answerPh} aria-label={t.answerPh} dir="auto" autoFocus className="h-9 flex-1 rounded-full" />
          <Button type="submit" size="sm" disabled={!text.trim()} className="rounded-full">
            <Send className="rtl:-scale-x-100" aria-hidden="true" />
            {t.answerSend}
          </Button>
        </form>
      )}
      {onChat && check.kind !== 'next' ? (
        <Button type="button" variant="ghost" size="sm" onClick={onChat} className={`${pill} self-start border border-dashed border-line text-ink-muted`}>
          <MessageSquareText aria-hidden="true" />
          {t.answerInChat}
        </Button>
      ) : null}
    </div>
  );
}
