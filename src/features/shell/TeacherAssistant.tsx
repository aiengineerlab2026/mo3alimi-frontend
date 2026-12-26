'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookOpen, ClipboardCheck, ClipboardList, GraduationCap, Plus, RefreshCw, Settings2, Users } from 'lucide-react';
import { ChatPanel, type LessonChatTool } from '@/features/chat/ChatPanel';
import { CourseCreateChat } from '@/features/courses/CourseCreateChat';
import { LearningSession } from '@/features/courses/LearningSession';
import { LessonCreateChat } from '@/features/courses/LessonCreateChat';
import { ExamBuilderChat } from '@/features/exams/ExamBuilderChat';
import { ExerciseCreateChat } from '@/features/exercises/ExerciseCreateChat';
import type { Dictionary } from '@/i18n/get-dictionary';
import { useCourseLessonsOffer } from './course-lessons-offer';
import { LessonChatHeader, type LessonActions } from './PreviewPills';
import { STUDENT_PREVIEW_EVENT, useLessonPartsOffer, type StudentPreviewRequest } from './lesson-parts-offer';
import { teacherCourseHome, teacherCourseHref, teacherCourseId, teacherLessonId } from './teacher-course-path';

/** Teacher chat: Add/Edit lesson on the course. Assessment and settings pills only while creating or editing a lesson. */
export function TeacherAssistant({ chat, courses, learning, exercises, exams, name }: { chat: Dictionary['chat']; courses: Dictionary['courses']; learning: Dictionary['learning']; exercises: Dictionary['exercises']; exams: Dictionary['exams']; name: string }) {
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const courseId = teacherCourseId(path);
  const lessonId = teacherLessonId(path);
  const editing = Boolean(lessonId);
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
  const [startedFor, setStartedFor] = useState<string | null>(null);
  const [tool, setTool] = useState<LessonChatTool>(null);
  const building = Boolean(courseId && !editing && (startedFor === courseId || params.get('build') === '1'));
  const lessonParts = useLessonPartsOffer();
  const courseLessons = useCourseLessonsOffer();
  const lang = path.split('/')[1] === 'ar' ? 'ar' : 'en';
  // Course creation happens in the chat: the workspace stays empty until the course exists.
  const creatingCourse = /\/teacher\/courses\/new\/?$/.test(path);
  // Exercises are described in the chat too: the AI drafts them, the teacher revises and sends.
  const creatingExercise = /\/teacher\/exercises\/new\/?$/.test(path);
  // Exams are built in the chat as well; the exam page beside it lists the questions.
  const examMatch = /\/teacher\/exams\/exam\/([^/]+)/.exec(path);
  const examId = examMatch ? (examMatch[1] === 'new' ? null : (examMatch[1] ?? null)) : undefined;
  const buildingExam = examId !== undefined;
  useEffect(() => {
    if (creatingCourse || creatingExercise || examId === null) window.dispatchEvent(new Event('m3:show-chat'));
  }, [creatingCourse, creatingExercise, examId]);

  const start = () => {
    if (!courseId) return;
    setStartedFor(courseId);
    window.dispatchEvent(new Event('m3:show-chat'));
    if (!teacherCourseHome(path, courseId)) router.push(teacherCourseHref(path, courseId));
  };

  const startEdit = () => {
    if (!courseLessons?.items.length) return;
    window.dispatchEvent(new Event('m3:show-chat'));
    if (courseLessons.items.length === 1) {
      const only = courseLessons.items[0];
      if (only) courseLessons.open(only.id);
      return;
    }
    setTool((x) => (x === 'pickLesson' ? null : 'pickLesson'));
  };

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
  if (creatingCourse) return <CourseCreateChat key={path} t={courses} chat={chat} lang={lang} />;
  if (creatingExercise) return <ExerciseCreateChat key={path} t={exercises} chat={chat} lang={lang} />;
  // One builder across new → created (same key), so the conversation survives the navigation.
  if (buildingExam) return <ExamBuilderChat key="exam-builder" t={exams} chat={chat} lang={lang} examId={examId} />;
  if (building && courseId) {
    return <LessonCreateChat t={courses} chat={chat} courseId={courseId} onLeave={() => setStartedFor(null)} />;
  }
  const canEditCourse = courseLessons?.canEdit !== false;
  const pills = canEditCourse
    ? [
        ...(courseId ? [{ label: courses.addLesson, onClick: start }] : []),
        ...(courseId && !editing && courseLessons?.items.length ? [{ label: courses.editLesson, onClick: startEdit }] : []),
      ]
    : [];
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
          ...(courseId ? [{ label: courses.addLesson, icon: Plus, onClick: start }] : []),
          {
            label: courses.actPreview,
            icon: GraduationCap,
            disabled: !lessonParts.parts.length || lessonParts.busy || !lessonId,
            onClick: () => lessonId && setPreview({ lessonId, source: lessonParts.acceptDraft ? 'draft' : 'saved' }),
          },
          { label: courses.actRegenerate, icon: RefreshCw, disabled: !lessonParts.regenerate || lessonParts.busy, onClick: () => void lessonParts.regenerate?.() },
          { label: courses.actAssessment, icon: ClipboardList, pressed: tool === 'assessment', onClick: () => toggle('assessment') },
          { label: courses.actSettings, icon: Settings2, pressed: tool === 'settings', onClick: () => toggle('settings') },
        ],
      }
      : undefined;
  const shownTool = editing ? (tool === 'pickLesson' ? null : tool) : tool === 'pickLesson' ? tool : null;
  const welcome = {
    name: name.split(/\s+/)[0] ?? name,
    suggestions: [
      { title: chat.sugCourse, sub: chat.sugCourseSub, icon: BookOpen, tone: 'bg-brand-soft text-brand', href: `/${lang}/teacher/courses/new` },
      { title: chat.sugExam, sub: chat.sugExamSub, icon: ClipboardList, tone: 'bg-amber-soft text-[#7A4E06]', href: `/${lang}/teacher/exercises/new` },
      { title: chat.sugGrade, sub: chat.sugGradeSub, icon: ClipboardCheck, tone: 'bg-success-soft text-success', prompt: chat.sugGradePrompt },
      { title: chat.sugClasses, sub: chat.sugClassesSub, icon: Users, tone: 'bg-violet-soft text-violet', prompt: chat.sugClassesPrompt },
    ],
  };
  return <ChatPanel t={chat} role="teacher" extraPills={pills} actions={card} header={header} welcome={welcome} lessonTool={shownTool} onLessonTool={setTool} />;
}
