'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ClipboardList, GraduationCap, Plus, RefreshCw, Settings2 } from 'lucide-react';
import { ChatPanel, type LessonChatTool } from '@/features/chat/ChatPanel';
import { resetChat } from '@/features/chat/live-chat';
import { BuilderChat } from '@/features/courses/BuilderChat';
import { LearningSession } from '@/features/courses/LearningSession';
import { ExamBuilderChat } from '@/features/exams/ExamBuilderChat';
import { ExerciseCreateChat } from '@/features/exercises/ExerciseCreateChat';
import type { Dictionary } from '@/i18n/get-dictionary';
import { LessonChatHeader, type LessonActions } from './PreviewPills';
import { STUDENT_PREVIEW_EVENT, useLessonPartsOffer, type StudentPreviewRequest } from './lesson-parts-offer';
import { teacherCourseId, teacherLessonId } from './teacher-course-path';

/** The lesson whose parts the chat last opened on; module state so a remounted panel does not clear again. */
let clearedFor: string | null = null;

/** Teacher chat. Assessment and settings pills only while creating or editing a lesson. */
export function TeacherAssistant({ chat, courses, learning, exercises, exams, name }: { chat: Dictionary['chat']; courses: Dictionary['courses']; learning: Dictionary['learning']; exercises: Dictionary['exercises']; exams: Dictionary['exams']; name: string }) {
  const path = usePathname();
  const courseId = teacherCourseId(path);
  const lessonId = teacherLessonId(path);
  const editing = Boolean(lessonId);
  // Opening a lesson's parts starts a clean chat: older messages belong to whatever came before.
  useEffect(() => {
    if (lessonId && lessonId !== clearedFor) resetChat();
    clearedFor = lessonId ?? null;
  }, [lessonId]);
  // Student preview of the open lesson: replaces the builder chat (kept, not deleted) until exited.
  const [preview, setPreview] = useState<StudentPreviewRequest | null>(null);
  useEffect(() => {
    const open = (e: Event) => {
      setPreview((e as CustomEvent<StudentPreviewRequest>).detail);
      window.dispatchEvent(new Event('m3:show-chat'));
    };
    window.addEventListener(STUDENT_PREVIEW_EVENT, open);
    return () => window.removeEventListener(STUDENT_PREVIEW_EVENT, open);
  }, []);
  const [tool, setTool] = useState<LessonChatTool>(null);
  const lessonParts = useLessonPartsOffer();
  const lang = path.split('/')[1] === 'ar' ? 'ar' : 'en';
  // Exercises are described in the chat too: the AI drafts them, the teacher revises and sends.
  const creatingExercise = /\/teacher\/exercises\/new\/?$/.test(path);
  // Courses and lessons can be described in the chat too; the AI asks for any missing required attribute.
  const creatingCourse = /\/teacher\/courses\/new\/?$/.test(path);
  const creatingLesson = courseId && /\/lessons\/new\/?$/.test(path) ? courseId : null;
  // Exams are built in the chat as well; the exam page beside it lists the questions.
  const examMatch = /\/teacher\/exams\/exam\/([^/]+)/.exec(path);
  // A lesson's Exam tab builds that lesson's exam: /teacher/courses/:c/lessons/:l/exam[/:examId | /new].
  const lessonExam = courseId && lessonId ? /\/lessons\/[^/]+\/exam(?:\/([^/]+))?\/?$/.exec(path) : null;
  const examId = examMatch ? (examMatch[1] === 'new' ? null : (examMatch[1] ?? null)) : lessonExam ? (lessonExam[1] === 'new' ? null : (lessonExam[1] ?? null)) : undefined;
  const buildingExam = examId !== undefined;
  useEffect(() => {
    if (creatingExercise || creatingCourse || creatingLesson || examId === null) window.dispatchEvent(new Event('m3:show-chat'));
  }, [creatingExercise, creatingCourse, creatingLesson, examId]);

  if (preview && preview.lessonId === lessonId) {
    return (
      <LearningSession
        key={`${preview.lessonId}:${preview.source}:${preview.part ?? 'all'}`}
        t={learning}
        lessonId={preview.lessonId}
        source={preview.source}
        part={preview.part}
        onExit={() => setPreview(null)}
        onWholeLesson={() => setPreview({ lessonId: preview.lessonId, source: preview.source })}
      />
    );
  }
  if (creatingCourse || creatingLesson) return <BuilderChat key={path} t={courses} chat={chat} lang={lang} courseId={creatingLesson ?? undefined} />;
  if (creatingExercise) return <ExerciseCreateChat key={path} t={exercises} chat={chat} lang={lang} />;
  // One builder across new → created (same key), so the conversation survives the navigation.
  if (buildingExam) return <ExamBuilderChat key={lessonExam ? `exam-builder:${lessonId}` : 'exam-builder'} t={exams} chat={chat} lang={lang} examId={examId} lesson={lessonExam && courseId && lessonId ? { courseId, lessonId, base: `/${lang}/teacher/courses/${courseId}/lessons/${lessonId}/exam` } : undefined} />;
  const toggle = (x: LessonChatTool) => setTool((cur) => (cur === x ? null : x));
  // Timeline design: one action card while a lesson is open; Add part sits at the end of the timeline.
  const header =
    editing && lessonParts ? (
      <LessonChatHeader
        course={lessonParts.courseTitle}
        title={lessonParts.lessonTitle ?? lessonParts.settings.title}
        draft={
          lessonParts.acceptDraft && lessonParts.discardDraft
            ? {
                unsaved: courses.draftUnsavedShort.replace('{n}', String(lessonParts.parts.length)),
                discard: courses.discardDraft,
                more: courses.moreActions,
                busy: lessonParts.busy,
                onDiscard: () => void lessonParts.discardDraft?.(),
              }
            : undefined
        }
      />
    ) : undefined;
  const card: LessonActions | undefined =
    editing && lessonParts
      ? {
        actions: [
          {
            label: courses.actPreview,
            icon: GraduationCap,
            disabled: !lessonParts.parts.length || lessonParts.busy || !lessonId,
            onClick: () => lessonId && setPreview({ lessonId, source: lessonParts.acceptDraft ? 'draft' : 'saved' }),
          },
          { label: courses.actRegenerate, icon: RefreshCw, disabled: !lessonParts.regenerate || lessonParts.busy, onClick: () => void lessonParts.regenerate?.() },
          { label: courses.actAddPart, icon: Plus, disabled: !lessonParts.writePart, pressed: tool === 'part', onClick: () => toggle('part') },
          { label: courses.actAssessment, icon: ClipboardList, pressed: tool === 'assessment', onClick: () => toggle('assessment') },
          { label: courses.actSettings, icon: Settings2, pressed: tool === 'settings', onClick: () => toggle('settings') },
        ],
      }
      : undefined;
  const shownTool = editing ? tool : null;
  const welcome = { name: name.split(/\s+/)[0] ?? name };
  return <ChatPanel t={chat} role="teacher" actions={card} header={header} welcome={welcome} lessonTool={shownTool} onLessonTool={setTool} />;
}
