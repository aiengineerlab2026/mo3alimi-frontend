'use client';

import { AlertTriangle, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { EmptyPanel } from '@/components/page-layout';
import { CompanionView } from './CompanionView';
import { playCompanion, primeCompanion, setCompanion, showCompanionCard, useCompanion } from './companion-view';
import { LessonNotes } from './LessonNotes';
import { LessonCreateForm } from './LessonCreateForm';
import { LessonParts } from './LessonParts';
import { clearLessonNotes, loadLessonNotes } from './lesson-notes';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { openPart, selectPart, setLessonPartsOffer, STUDENT_PREVIEW_EVENT, type LessonPartsOffer, type StudentPreviewRequest } from '@/features/shell/lesson-parts-offer';
import { bff } from './client-api';
import { errText } from './CourseForms';
import { PartVideoManager } from './PartVideoManager';
import { partsFromDraft } from './preview-parts';
import { COURSE_SAVED_EVENT } from './course-saved';
import { uploadChunks, xhrPutChunk } from './video-upload';
import { askLessonAssistant, createLessonExam, writeExamQuestions } from './lesson-assistant';
import { GenerationPercent } from './GenerationPercent';
import { lessonStage } from './generation-progress';
import { documentListSchema, visualSchema, assessmentSchema, jobSchema, partSchema, partVideoSchema, partVideoListSchema, type PartVideo, QUESTION_TYPES, lessonDetailSchema, lessonSchema, type Audience, type Part, type PartType, type Lesson, type LessonDiagram, type LessonDraft } from './types';

type T = Dictionary['courses'];
// Parts saved before the tutor redesign may hold {{pN}}/{{answer}} slots; the tutor rewrites them at play time.
const SLOT = /\{\{\s*(?:answer|p\d+)\s*\}\}/g;
const noSlots = (s: string) => s.replace(SLOT, '').replace(/ {2,}/g, ' ');
const sortedJson = (o: object) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** How long a selected part's title stays in the panel before its image/page. */
const PART_TITLE_MS = 2000;
const partImageSchema = z.object({ visual: visualSchema });

export function LessonEditor({ t, lang, courseId, courseLang, courseTitle, hasVoice, initial }: { t: T; lang: string; courseId: string; courseLang: 'ar' | 'en'; courseTitle: string; hasVoice: boolean; initial: { lesson: Lesson; parts: Part[]; draft: LessonDraft | null; diagrams?: LessonDiagram[]; courseAudience: Audience } }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [regeneratingPart, setRegeneratingPart] = useState(false);
  const [replanning, setReplanning] = useState(false);
  // Names of the lesson's reference documents, for "Add part" from the lesson material.
  const [docs, setDocs] = useState<{ id: string; fileName: string }[]>([]);
  const hasRefs = data.lesson.references.length > 0;
  useEffect(() => {
    if (!hasRefs) return;
    void bff(`/courses/${courseId}/documents`, documentListSchema).then((r) => setDocs(r.items), () => {});
  }, [courseId, hasRefs]);
  const { lesson, parts, draft } = data;
  const companion = useCompanion();
  const review = lesson.status === 'review' && draft ? draft : null;
  const previewParts = review ? partsFromDraft(lesson.id, review) : parts;
  const diagrams = useMemo(() => review?.diagrams ?? data.diagrams ?? [], [review?.diagrams, data.diagrams]);
  const diagramsJson = JSON.stringify(diagrams);
  const reload = useCallback(async () => {
    setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
  }, [lesson.id]);

  /**
   * Shows a part in the material panel: its title for 2 s, then its image/page. A non-question part without one
   * gets an illustration generated from its text (stored with the part, so it is made once). The latest pick wins.
   */
  const showSeq = useRef(0);
  const showPart = useCallback(
    async (i: number) => {
      const p = previewParts[i];
      if (!p) return;
      const my = ++showSeq.current;
      showCompanionCard({ title: p.title, status: 'title' });
      await new Promise((r) => setTimeout(r, PART_TITLE_MS));
      if (showSeq.current !== my) return;
      let visual = p.visuals[0];
      // Question-only parts get no AI illustration: the question stays on its title card.
      if (!visual && QUESTION_TYPES.has(p.type)) return;
      if (!visual) {
        showCompanionCard({ title: p.title, status: 'generating' });
        try {
          visual = (await bff(`/lessons/${lesson.id}/part-image`, partImageSchema, { method: 'POST', body: { partKey: p.partKey, source: review ? 'draft' : 'saved' } })).visual;
          void reload().catch(() => {});
        } catch {
          if (showSeq.current === my) showCompanionCard({ title: p.title, status: 'failed' });
          return;
        }
        if (showSeq.current !== my) return;
      }
      playCompanion({ diagrams, focus: null, visuals: [visual], highlight: { nodes: [], edges: [] } });
    },
    [previewParts, diagrams, lesson.id, review, reload],
  );
  // A lesson that just finished generating opens on its first part.
  const wasGenerating = useRef(lesson.status === 'generating');
  useEffect(() => {
    if (lesson.status === 'generating') wasGenerating.current = true;
    else if (wasGenerating.current) {
      wasGenerating.current = false;
      void showPart(0);
      // The save bar and the Parts count are server-rendered: refresh them so the new draft can be saved.
      router.refresh();
    }
  }, [lesson.status, showPart, router]);
  // Part videos, by part key (ready ones; the newest wins).
  const [videos, setVideos] = useState<ReadonlyMap<string, PartVideo>>(() => new Map());
  const fetchVideos = useCallback(async () => {
    const list = await bff(`/lessons/${lesson.id}/videos`, partVideoListSchema).catch(() => ({ items: [] as PartVideo[] }));
    const byKey = new Map<string, PartVideo>();
    for (const x of list.items) if (x.status === 'ready' && !byKey.has(x.partKey)) byKey.set(x.partKey, x);
    return byKey;
  }, [lesson.id]);
  const loadVideos = useCallback(async () => setVideos(await fetchVideos()), [fetchVideos]);
  // Again after every lesson change: deleting or regenerating parts removes their videos.
  useEffect(() => {
    let alive = true;
    void fetchVideos().then((v) => {
      if (alive) setVideos(v);
    });
    return () => {
      alive = false;
    };
  }, [fetchVideos, data]);
  // Also refills the panel after a student preview clears it on exit.
  const companionEmpty = companion === null;
  useEffect(() => {
    primeCompanion(JSON.parse(diagramsJson) as typeof diagrams);
  }, [diagramsJson, companionEmpty]);
  useEffect(() => () => setCompanion(null), [lesson.id]);
  useEffect(() => {
    void loadLessonNotes(lesson.id);
    return () => clearLessonNotes();
  }, [lesson.id]);

  useEffect(() => {
    window.dispatchEvent(new Event('m3:show-chat'));
  }, [lesson.id]);

  useEffect(() => {
    const labels = {
      edit: t.edit,
      delete: t.delete,
      title: t.f.title,
      content: t.f.content,
      question: t.f.question,
      preview: t.previewPart,
      audience: t.audience,
      description: t.lessonDesc,
      askLimit: t.lessonAskLimit,
      askLimitHint: t.lessonAskLimitHint,
      dueAt: t.lessonDueAt,
      dueAtHint: t.lessonDueAtHint,
      instructions: t.assess.instructions,
      instructionsPh: t.assess.instructionsPh,
      generate: t.assess.generate,
      suggestions: t.assess.suggestions,
      editSettings: t.editSettings,
      addAssessment: t.addAssessment,
      addPart: t.addPart,
      partOf: t.partOf,
      correct: t.f.correct,
      draftIntro: t.draftIntro,
      requireAttachment: t.requireAttachment,
      attachmentNote: t.attachmentNote,
      unusedVisuals: t.unusedVisuals,
      selectAll: t.selectAllParts,
      selectPart: t.selectPart,
      deleteSelected: t.deleteSelectedParts,
      deleteSelectedConfirm: t.deleteSelectedPartsConfirm,
      keepOnePart: t.keepOnePart,
      companionTitle: t.companionTitle,
      unitNames: t.refs.unit,
    };
    const writePart: LessonPartsOffer['writePart'] = lesson.status === 'generating' || review ? undefined : async ({ video, ...body }) => {
              setBusy(true);
              setError(null);
              try {
                const created = await bff(`/lessons/${lesson.id}/parts/write`, partSchema, { method: 'POST', body });
                if (video) {
                  // ponytail: no resume here; a failed upload is retried from the part's own video tile.
                  const job = await bff(`/lessons/${lesson.id}/videos`, partVideoSchema, { method: 'POST', body: { partKey: created.partKey, fileName: video.name.slice(0, 200) || 'video', sizeBytes: video.size } });
                  await uploadChunks({ file: video, from: 0, chunkBytes: job.chunkBytes ?? 6 * 1024 * 1024, put: xhrPutChunk((o) => `/api/v1/videos/${job.id}/chunks?offset=${o}`), received: () => bff(`/videos/${job.id}`, partVideoSchema).then((x) => x.receivedBytes), onProgress: () => {} }).catch(() => setError(t.video.failed));
                  await loadVideos();
                }
                setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
                selectPart(created.position);
              } catch (e) {
                setError(errText(t, e));
                throw e;
              } finally {
                setBusy(false);
              }
            };
    /** Saves part `index` (the draft's while one is under review); throws, so callers decide how to report. */
    async function savePart(index: number, next: Parameters<LessonPartsOffer['save']>[1]) {
      const fields = { type: next.type as PartType, title: next.title, content: next.content, question: next.question, attachmentRequired: next.attachmentRequired, diagramFocus: next.diagramFocus, material: next.material };
      if (review) {
        await bff(`/lessons/${lesson.id}/draft`, lessonDetailSchema, { method: 'PUT', body: { ...review, parts: review.parts.map((p, j) => (j === index ? { ...p, ...fields } : p)) } });
      } else {
        const p = data.parts[index];
        if (!p) return;
        await bff(`/parts/${p.id}`, partSchema, { method: 'PATCH', body: fields });
      }
      setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
    }
    setLessonPartsOffer({
      busy: busy || lesson.status === 'generating',
      regenerating: regeneratingPart ? t.partEdit.regeneratingPart : lesson.status === 'generating' ? t.generating : undefined,
      labels,
      lang: courseLang,
      hasVoice,
      courseTitle,
      lessonTitle: review?.title || lesson.title || t.untitledLesson,
      parts: previewParts.map((p) => ({
        key: p.id,
        type: p.type,
        typeLabel: t.partType[p.type],
        title: p.title,
        content: noSlots(p.content),
        question: p.question,
        tone: p.type === 'multiple_choice' ? 'choice' : QUESTION_TYPES.has(p.type) ? 'question' : 'content',
        options: p.options,
        correctOptionId: p.correctOptionId,
        attachmentRequired: p.attachmentRequired,
        visuals: p.visuals,
        diagramFocus: p.diagramFocus,
        material: p.material,
      })),
      unusedVisuals: review?.unusedVisuals ?? [],
      diagrams,
      settings: { title: lesson.title, audience: lesson.targetAudience, description: lesson.description, override: lesson.audienceOverride, courseAudience: data.courseAudience, askLimit: lesson.askLimit, narrationVoice: lesson.narrationVoice, dueAt: lesson.dueAt?.toISOString() ?? null },
      coursesT: t,
      suggestedAssessments: review?.suggestedAssessments ?? lesson.suggestedAssessments,
      // Only once there is something to preview; the draft under review is what the teacher sees.
      showPart: (i) => void showPart(i),
      previewPart: previewParts.length
        ? (part) => window.dispatchEvent(new CustomEvent<StudentPreviewRequest>(STUDENT_PREVIEW_EVENT, { detail: { lessonId: lesson.id, source: review ? 'draft' : 'saved', part } }))
        : undefined,
      renderMaterial: () => <CompanionView t={t} lessonId={lesson.id} onChanged={reload} notes={false} />,
      renderVideo: (i) => {
        const key = previewParts[i]?.partKey;
        return key ? <PartVideoManager key={key} t={t} lessonId={lesson.id} partKey={key} video={videos.get(key)} onChanged={loadVideos} /> : null;
      },
      saveSettings: async (next) => {
        setError(null);
        try {
          await bff(`/lessons/${lesson.id}`, lessonSchema, {
            method: 'PATCH',
            body: { title: next.title, targetAudience: next.audience, description: next.description, audienceOverride: next.override, askLimit: next.askLimit, narrationVoice: next.narrationVoice, dueAt: next.dueAt },
          });
          // Content made with the old audience settings: offer to regenerate (a new draft; saved parts stay until accepted).
          const audienceChanged = next.audience !== lesson.targetAudience || sortedJson(next.override) !== sortedJson(lesson.audienceOverride);
          const generated = lesson.status === 'review' || data.parts.length > 0;
          if (audienceChanged && generated && confirm(t.aud.confirmRegenerateLesson)) {
            await bff(`/lessons/${lesson.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `aud-${lesson.id}-${Date.now()}` } });
          }
          setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
        } catch (e) {
          setError(errText(t, e));
          throw e;
        }
      },
      generateAssessment: async (instructions) => {
        setBusy(true);
        setError(null);
        try {
          await bff(`/lessons/${lesson.id}/assessments/generate`, assessmentSchema, {
            method: 'POST',
            body: { instructions },
            headers: { 'idempotency-key': `asm-${lesson.id}-${Date.now()}` },
          });
          // Stay on the Parts tab; the new assessment shows in the Exam tab (its count updates).
          router.refresh();
        } catch (e) {
          setError(errText(t, e));
          throw e;
        } finally {
          setBusy(false);
        }
      },
      save: async (index, next) => {
        setError(null);
        try {
          await savePart(index, next);
        } catch (e) {
          setError(errText(t, e));
        }
      },
      remove: async (indexes) => {
        if (!indexes.length) return;
        setError(null);
        const drop = new Set(indexes);
        // A draft keeps at least one part (the backend requires it); saved lessons may lose them all.
        if (review && review.parts.every((_, j) => drop.has(j))) return setError(t.keepOnePart);
        if (!confirm(indexes.length === 1 ? t.confirmDelete : t.deleteSelectedPartsConfirm.replace('{n}', String(indexes.length)))) return;
        try {
          if (review) {
            await bff(`/lessons/${lesson.id}/draft`, lessonDetailSchema, { method: 'PUT', body: { ...review, parts: review.parts.filter((_, j) => !drop.has(j)) } });
          } else {
            // ponytail: one DELETE per part, a bulk endpoint if lessons grow past ~20 parts.
            for (const p of data.parts.filter((_, j) => drop.has(j))) await bff(`/parts/${p.id}`, z.unknown(), { method: 'DELETE' });
          }
          setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
        } catch (e) {
          setError(errText(t, e));
        }
      },
      add:
        lesson.status === 'generating' || review
          ? undefined
          : async () => {
              setError(null);
              try {
                const created = await bff(`/lessons/${lesson.id}/parts`, partSchema, { method: 'POST', body: { type: 'concept', title: t.partType.concept } });
                setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
                selectPart(created.position);
              } catch (e) {
                setError(errText(t, e));
              }
            },
      writePart,
      // Typed requests: the assistant reads them against the whole course and runs what it read; 'chat' falls through.
      assist: async (messages, say) => {
        const r = await askLessonAssistant(lesson.id, messages, null, openPart.index >= 0 ? openPart.index : null);
        if (r.kind === 'chat') return false;
        say(r.reply);
        if (r.kind === 'edit_lesson' && r.lesson) {
          await bff(`/lessons/${lesson.id}`, lessonSchema, { method: 'PATCH', body: r.lesson });
          setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
          router.refresh(); // the title also shows in server-rendered headers
          say(`${r.reply}\n\n${t.assistant.edited}`);
        } else if (r.kind === 'edit_part' && r.edit) {
          const p = (review?.parts ?? data.parts)[r.edit.index];
          if (!p) return true;
          await savePart(r.edit.index, { type: p.type, title: p.title, content: p.content, question: p.question, attachmentRequired: p.attachmentRequired, diagramFocus: p.diagramFocus, material: p.material, ...r.edit.changes });
          selectPart(r.edit.index);
          say(`${r.reply}\n\n${t.assistant.edited}`);
        } else if (r.kind === 'add_part' && r.part) {
          if (!writePart) return say(`${r.reply}\n\n${t.assistant.notNow}`), true;
          await writePart({ ...r.part, video: null });
          say(`${r.reply}\n\n${t.assistant.partAdded}`);
        } else if (r.kind === 'create_exam' && r.exam) {
          const id = await createLessonExam(courseId, lesson.id, r.exam);
          router.push(`/${lang}/teacher/courses/${courseId}/lessons/${lesson.id}/exam/${id}`);
        } else if (r.kind === 'add_exam_questions' && r.questions) {
          await writeExamQuestions(r.questions);
          say(`${r.reply}\n\n${t.assistant.questionsStarted}`);
        }
        return true;
      },
      materials: lesson.references.flatMap((r) => {
        const d = docs.find((x) => x.id === r.documentId);
        return d ? [{ documentId: r.documentId, fileName: d.fileName, from: r.fromUnit, to: r.toUnit }] : [];
      }),
      acceptDraft: review
        ? async () => {
            if (busy) return;
            setBusy(true);
            setError(null);
            try {
              await bff(`/lessons/${lesson.id}/draft/accept`, lessonDetailSchema, { method: 'POST' });
              setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
            } catch (e) {
              setError(errText(t, e));
            } finally {
              setBusy(false);
            }
          }
        : undefined,
      regeneratePart:
        lesson.status === 'generating'
          ? undefined
          : async (index) => {
              if (busy || !confirm(t.partEdit.regeneratePartConfirm)) return;
              setBusy(true);
              setRegeneratingPart(true);
              setError(null);
              try {
                await bff(`/lessons/${lesson.id}/parts/${index}/regenerate`, lessonDetailSchema, { method: 'POST' });
                setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
              } catch (e) {
                setError(errText(t, e));
              } finally {
                setBusy(false);
                setRegeneratingPart(false);
              }
            },
      chooseVisual:
        lesson.status === 'generating'
          ? undefined
          : async (index, visual) => {
              if (busy || !confirm(t.partEdit.useVisualConfirm)) return;
              setBusy(true);
              setRegeneratingPart(true);
              setError(null);
              try {
                setData(await bff(`/lessons/${lesson.id}/parts/${index}/visual`, lessonDetailSchema, { method: 'POST', body: visual }));
              } catch (e) {
                setError(errText(t, e));
              } finally {
                setBusy(false);
                setRegeneratingPart(false);
              }
            },
      // Regenerating opens the lesson form again (prefilled); its Generate button starts the new draft. Saved parts stay until it is accepted.
      regenerate: lesson.status !== 'generating' && (review || data.parts.length) ? () => Promise.resolve(setReplanning(true)) : undefined,
      discardDraft: review
        ? async () => {
            if (busy || !confirm(t.discardConfirm)) return;
            setBusy(true);
            setError(null);
            try {
              await bff(`/lessons/${lesson.id}/draft/discard`, lessonDetailSchema, { method: 'POST' });
              setData(await bff(`/lessons/${lesson.id}`, lessonDetailSchema));
            } catch (e) {
              setError(errText(t, e));
            } finally {
              setBusy(false);
            }
          }
        : undefined,
    });
    return () => setLessonPartsOffer(null);
  }, [busy, courseId, courseLang, courseTitle, hasVoice, lesson.narrationVoice, data.courseAudience, data.parts, diagrams, lang, loadVideos, previewParts, review, router, lesson.askLimit, lesson.dueAt, lesson.description, lesson.audienceOverride, lesson.id, lesson.status, lesson.suggestedAssessments, lesson.targetAudience, lesson.title, lesson.references, docs, regeneratingPart, reload, showPart, t, videos]);


  // The course-level save bar saved this lesson's draft: show the saved parts.
  useEffect(() => {
    const on = () => void reload().catch(() => {});
    window.addEventListener(COURSE_SAVED_EVENT, on);
    return () => window.removeEventListener(COURSE_SAVED_EVENT, on);
  }, [reload]);

  // Poll while the background job runs.
  useEffect(() => {
    if (lesson.status !== 'generating') return;
    const h = setInterval(() => void reload().catch(() => {}), 2500);
    return () => {
      clearInterval(h);
    };
  }, [lesson.status, reload]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
    }
  };

  const generate = () =>
    act(async () => {
      await bff(`/lessons/${lesson.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `gen-${lesson.id}-${Date.now()}` } });
    });


  const phase =
    lesson.phase === 'indexing' ? { title: t.indexing, body: t.indexingBody }
    : lesson.phase === 'planning' ? { title: t.planning, body: t.planningBody }
    : lesson.phase === 'reviewing' ? { title: t.reviewing, body: t.reviewingBody }
    : { title: t.generating, body: t.generatingBody };

  if (replanning) {
    return (
      <LessonCreateForm
        t={t}
        lang={lang}
        courseId={courseId}
        lesson={lesson}
        onCancel={() => setReplanning(false)}
        onDone={() => {
          setReplanning(false);
          void reload().catch(() => {});
        }}
      />
    );
  }

  return (
    <div className="relative flex min-h-full min-w-0 flex-1 flex-col gap-5">
      {error ? (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertTriangle className="size-4" aria-hidden="true" />
          {error}
        </p>
      ) : null}

      {/* Reads the offer this editor publishes; only it re-renders when the offer changes (the editor must not, or it republishes in a loop). */}
      <LessonParts cancelLabel={t.fold.cancel} />

      {lesson.status === 'generating' && previewParts.length ? null : lesson.status === 'generating' ? (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-brand-soft p-4 text-brand-strong shadow-card">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {phase.title} <GenerationPercent stage={lessonStage(lesson.phase, lesson.phaseAt)} />
            </p>
            <p className="text-sm">{phase.body}</p>
          </div>
        </div>
      ) : lesson.status === 'failed' ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-danger/25 bg-danger-soft p-4 text-danger">
          <AlertTriangle className="size-5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.failedTitle}</p>
            <p className="text-sm">{(t.errors as Record<string, string>)[lesson.lastError ?? ''] ?? t.errors.UNKNOWN}</p>
          </div>
          <Button type="button" onClick={() => void generate()} disabled={busy} className="rounded-xl">
            <RefreshCw aria-hidden="true" />
            {t.retry}
          </Button>
        </div>
      ) : !review && !parts.length ? (
        <Button type="button" onClick={() => void generate()} disabled={busy} className="rounded-xl shadow-brand">
          <Sparkles aria-hidden="true" />
          {t.generate}
        </Button>
      ) : diagrams.length || companion ? (
        // The material opens in the part editor's Preview tab only.
        <LessonNotes t={t.notes} />
      ) : (
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <EmptyPanel />
          <LessonNotes t={t.notes} />
        </div>
      )}
      {lesson.status === 'generating' || lesson.status === 'failed' || (!review && !parts.length) ? <LessonNotes t={t.notes} /> : null}
    </div>
  );
}
