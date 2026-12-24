'use client';

import { AlertTriangle, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { EmptyPanel } from '@/components/page-layout';
import { CompanionView } from './CompanionView';
import { playCompanion, primeCompanion, setCompanion, showCompanionCard, useCompanion } from './companion-view';
import { LessonNotes } from './LessonNotes';
import { clearLessonNotes, loadLessonNotes } from './lesson-notes';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { setSectionPartsOffer, STUDENT_PREVIEW_EVENT, type StudentPreviewRequest } from '@/features/shell/section-parts-offer';
import { bff } from './client-api';
import { errText } from './CourseForms';
import { PartVideoManager } from './PartVideoManager';
import { partsFromDraft } from './preview-parts';
import { visualSchema, assessmentSchema, jobSchema, partSchema, partVideoListSchema, type PartVideo, QUESTION_TYPES, sectionDetailSchema, sectionSchema, type Audience, type Part, type Section, type SectionDiagram, type SectionDraft } from './types';

type T = Dictionary['courses'];
// Parts saved before the tutor redesign may hold {{pN}}/{{answer}} slots; the tutor rewrites them at play time.
const SLOT = /\{\{\s*(?:answer|p\d+)\s*\}\}/g;
const noSlots = (s: string) => s.replace(SLOT, '').replace(/ {2,}/g, ' ');
const sortedJson = (o: object) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** How long a selected part's title stays in the panel before its image/page. */
const PART_TITLE_MS = 2000;
const partImageSchema = z.object({ visual: visualSchema });

export function SectionEditor({ t, lang, courseId, courseLang, courseTitle, hasVoice, initial }: { t: T; lang: string; courseId: string; courseLang: 'ar' | 'en'; courseTitle: string; hasVoice: boolean; initial: { section: Section; parts: Part[]; draft: SectionDraft | null; diagrams?: SectionDiagram[]; courseAudience: Audience } }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { section, parts, draft } = data;
  const companion = useCompanion();
  const review = section.status === 'review' && draft ? draft : null;
  const previewParts = review ? partsFromDraft(section.id, review) : parts;
  const diagrams = useMemo(() => review?.diagrams ?? data.diagrams ?? [], [review?.diagrams, data.diagrams]);
  const diagramsJson = JSON.stringify(diagrams);
  const reload = useCallback(async () => {
    setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
  }, [section.id]);

  /**
   * Shows a part in the material panel: its title for 2 s, then its image/page. A part without one gets an
   * illustration generated from its text (stored with the part, so it is made once). The latest pick wins.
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
      if (!visual) {
        showCompanionCard({ title: p.title, status: 'generating' });
        try {
          visual = (await bff(`/sections/${section.id}/part-image`, partImageSchema, { method: 'POST', body: { partKey: p.partKey, source: review ? 'draft' : 'saved' } })).visual;
          void reload().catch(() => {});
        } catch {
          if (showSeq.current === my) showCompanionCard({ title: p.title, status: 'failed' });
          return;
        }
        if (showSeq.current !== my) return;
      }
      playCompanion({ diagrams, focus: null, visuals: [visual], highlight: { nodes: [], edges: [] } });
    },
    [previewParts, diagrams, section.id, review, reload],
  );
  // A section that just finished generating opens on its first part.
  const wasGenerating = useRef(section.status === 'generating');
  useEffect(() => {
    if (section.status === 'generating') wasGenerating.current = true;
    else if (wasGenerating.current) {
      wasGenerating.current = false;
      void showPart(0);
    }
  }, [section.status, showPart]);
  // Part videos, by part key (ready ones; the newest wins).
  const [videos, setVideos] = useState<ReadonlyMap<string, PartVideo>>(() => new Map());
  const fetchVideos = useCallback(async () => {
    const list = await bff(`/sections/${section.id}/videos`, partVideoListSchema).catch(() => ({ items: [] as PartVideo[] }));
    const byKey = new Map<string, PartVideo>();
    for (const x of list.items) if (x.status === 'ready' && !byKey.has(x.partKey)) byKey.set(x.partKey, x);
    return byKey;
  }, [section.id]);
  const loadVideos = useCallback(async () => setVideos(await fetchVideos()), [fetchVideos]);
  // Again after every section change: deleting or regenerating parts removes their videos.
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
  useEffect(() => () => setCompanion(null), [section.id]);
  useEffect(() => {
    void loadLessonNotes(section.id);
    return () => clearLessonNotes();
  }, [section.id]);

  useEffect(() => {
    window.dispatchEvent(new Event('m3:show-chat'));
  }, [section.id]);

  useEffect(() => {
    const labels = {
      edit: t.edit,
      delete: t.delete,
      title: t.f.title,
      content: t.f.content,
      question: t.f.question,
      preview: t.previewPart,
      audience: t.audience,
      description: t.sectionDesc,
      askLimit: t.sectionAskLimit,
      askLimitHint: t.sectionAskLimitHint,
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
      companionTitle: t.companionTitle,
      unitNames: t.refs.unit,
    };
    setSectionPartsOffer({
      busy: busy || section.status === 'generating',
      labels,
      lang: courseLang,
      hasVoice,
      courseTitle,
      sectionTitle: review?.title || section.title || t.untitledSection,
      parts: previewParts.map((p) => ({
        key: p.id,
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
      settings: { title: section.title, audience: section.targetAudience, description: section.description, override: section.audienceOverride, courseAudience: data.courseAudience, askLimit: section.askLimit, narrationVoice: section.narrationVoice },
      coursesT: t,
      suggestedAssessments: review?.suggestedAssessments ?? section.suggestedAssessments,
      // Only once there is something to preview; the draft under review is what the teacher sees.
      showPart: (i) => void showPart(i),
      previewPart: previewParts.length
        ? (part) => window.dispatchEvent(new CustomEvent<StudentPreviewRequest>(STUDENT_PREVIEW_EVENT, { detail: { sectionId: section.id, source: review ? 'draft' : 'saved', part } }))
        : undefined,
      renderVideo: (i) => {
        const key = previewParts[i]?.partKey;
        return key ? <PartVideoManager key={key} t={t} sectionId={section.id} partKey={key} video={videos.get(key)} onChanged={loadVideos} /> : null;
      },
      saveSettings: async (next) => {
        setError(null);
        try {
          await bff(`/sections/${section.id}`, sectionSchema, {
            method: 'PATCH',
            body: { title: next.title, targetAudience: next.audience, description: next.description, audienceOverride: next.override, askLimit: next.askLimit, narrationVoice: next.narrationVoice },
          });
          // Content made with the old audience settings: offer to regenerate (a new draft; saved parts stay until accepted).
          const audienceChanged = next.audience !== section.targetAudience || sortedJson(next.override) !== sortedJson(section.audienceOverride);
          const generated = section.status === 'review' || data.parts.length > 0;
          if (audienceChanged && generated && confirm(t.aud.confirmRegenerateSection)) {
            await bff(`/sections/${section.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `aud-${section.id}-${Date.now()}` } });
          }
          setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
        } catch (e) {
          setError(errText(t, e));
          throw e;
        }
      },
      generateAssessment: async (instructions) => {
        setBusy(true);
        setError(null);
        try {
          const created = await bff(`/sections/${section.id}/assessments/generate`, assessmentSchema, {
            method: 'POST',
            body: { instructions },
            headers: { 'idempotency-key': `asm-${section.id}-${Date.now()}` },
          });
          router.push(`/${lang}/teacher/courses/${courseId}/assessments/${created.id}`);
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
          const current = review ?? null;
          if (current) {
            const nextParts = current.parts.map((p, j) => (j === index ? { ...p, title: next.title, content: next.content, question: next.question, attachmentRequired: next.attachmentRequired, diagramFocus: next.diagramFocus, material: next.material } : p));
            await bff(`/sections/${section.id}/draft`, sectionDetailSchema, { method: 'PUT', body: { ...current, parts: nextParts } });
          } else {
            const p = data.parts[index];
            if (!p) return;
            await bff(`/parts/${p.id}`, partSchema, { method: 'PATCH', body: { title: next.title, content: next.content, question: next.question, attachmentRequired: next.attachmentRequired, diagramFocus: next.diagramFocus, material: next.material } });
          }
          setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
        } catch (e) {
          setError(errText(t, e));
        }
      },
      remove: async (index) => {
        if (!confirm(t.confirmDelete)) return;
        setError(null);
        try {
          if (review) {
            if (review.parts.length <= 1) return;
            await bff(`/sections/${section.id}/draft`, sectionDetailSchema, { method: 'PUT', body: { ...review, parts: review.parts.filter((_, j) => j !== index) } });
          } else {
            const p = data.parts[index];
            if (!p) return;
            await bff(`/parts/${p.id}`, z.unknown(), { method: 'DELETE' });
          }
          setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
        } catch (e) {
          setError(errText(t, e));
        }
      },
      add:
        section.status === 'generating' || review
          ? undefined
          : async () => {
              setError(null);
              try {
                await bff(`/sections/${section.id}/parts`, partSchema, { method: 'POST', body: { type: 'concept', title: t.partType.concept } });
                setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
              } catch (e) {
                setError(errText(t, e));
              }
            },
      acceptDraft: review
        ? async () => {
            if (busy) return;
            setBusy(true);
            setError(null);
            try {
              await bff(`/sections/${section.id}/draft/accept`, sectionDetailSchema, { method: 'POST' });
              setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
            } catch (e) {
              setError(errText(t, e));
            } finally {
              setBusy(false);
            }
          }
        : undefined,
      // Regenerating only produces a new draft; saved parts stay until it is accepted.
      regenerate:
        section.status !== 'generating' && (review || data.parts.length)
        ? async () => {
            if (busy || section.status === 'generating') return;
            setBusy(true);
            setError(null);
            try {
              await bff(`/sections/${section.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `gen-${section.id}-${Date.now()}` } });
              setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
            } catch (e) {
              setError(errText(t, e));
            } finally {
              setBusy(false);
            }
          }
        : undefined,
      discardDraft: review
        ? async () => {
            if (busy || !confirm(t.discardConfirm)) return;
            setBusy(true);
            setError(null);
            try {
              await bff(`/sections/${section.id}/draft/discard`, sectionDetailSchema, { method: 'POST' });
              setData(await bff(`/sections/${section.id}`, sectionDetailSchema));
            } catch (e) {
              setError(errText(t, e));
            } finally {
              setBusy(false);
            }
          }
        : undefined,
    });
    return () => setSectionPartsOffer(null);
  }, [busy, courseId, courseLang, courseTitle, hasVoice, section.narrationVoice, data.courseAudience, data.parts, diagrams, lang, loadVideos, previewParts, review, router, section.askLimit, section.description, section.audienceOverride, section.id, section.status, section.suggestedAssessments, section.targetAudience, section.title, showPart, t, videos]);


  // Poll while the background job runs.
  useEffect(() => {
    if (section.status !== 'generating') return;
    const h = setInterval(() => void reload().catch(() => {}), 2500);
    return () => {
      clearInterval(h);
    };
  }, [section.status, reload]);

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
      await bff(`/sections/${section.id}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `gen-${section.id}-${Date.now()}` } });
    });


  const phase =
    section.phase === 'indexing' ? { title: t.indexing, body: t.indexingBody }
    : section.phase === 'planning' ? { title: t.planning, body: t.planningBody }
    : section.phase === 'reviewing' ? { title: t.reviewing, body: t.reviewingBody }
    : { title: t.generating, body: t.generatingBody };

  return (
    <div className="relative flex min-h-full min-w-0 flex-1 flex-col gap-5">
      {error ? (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertTriangle className="size-4" aria-hidden="true" />
          {error}
        </p>
      ) : null}

      {section.status === 'generating' ? (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-brand-soft p-4 text-brand-strong shadow-card">
          <Loader2 className="size-5 animate-spin" aria-hidden="true" />
          <div>
            <p className="font-semibold">{phase.title}</p>
            <p className="text-sm">{phase.body}</p>
          </div>
        </div>
      ) : section.status === 'failed' ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-danger/25 bg-danger-soft p-4 text-danger">
          <AlertTriangle className="size-5" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t.failedTitle}</p>
            <p className="text-sm">{(t.errors as Record<string, string>)[section.lastError ?? ''] ?? t.errors.UNKNOWN}</p>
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
        // A playing preview always shows the material frame, with a placeholder for parts without a chart or image.
        <CompanionView t={t} sectionId={section.id} onChanged={reload} />
      ) : (
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <EmptyPanel />
          <LessonNotes t={t.notes} />
        </div>
      )}
      {section.status === 'generating' || section.status === 'failed' || (!review && !parts.length) ? <LessonNotes t={t.notes} /> : null}
    </div>
  );
}
