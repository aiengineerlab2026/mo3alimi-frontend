'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookOpen, ClipboardCheck, ClipboardList, GraduationCap, Plus, RefreshCw, Settings2, Users } from 'lucide-react';
import { ChatPanel, type SectionChatTool } from '@/features/chat/ChatPanel';
import { CourseCreateChat } from '@/features/courses/CourseCreateChat';
import { LearningSession } from '@/features/courses/LearningSession';
import { SectionCreateChat } from '@/features/courses/SectionCreateChat';
import type { Dictionary } from '@/i18n/get-dictionary';
import { useCourseSectionsOffer } from './course-sections-offer';
import { SectionChatHeader, type SectionActions } from './PreviewPills';
import { STUDENT_PREVIEW_EVENT, useSectionPartsOffer, type StudentPreviewRequest } from './section-parts-offer';
import { teacherCourseHome, teacherCourseHref, teacherCourseId, teacherSectionId } from './teacher-course-path';

/** Teacher chat: Add/Edit section on the course. Assessment and settings pills only while creating or editing a section. */
export function TeacherAssistant({ chat, courses, learning, name }: { chat: Dictionary['chat']; courses: Dictionary['courses']; learning: Dictionary['learning']; name: string }) {
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const courseId = teacherCourseId(path);
  const sectionId = teacherSectionId(path);
  const editing = Boolean(sectionId);
  // Student preview of the open section: replaces the builder chat (kept, not deleted) until exited.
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
  const [tool, setTool] = useState<SectionChatTool>(null);
  const building = Boolean(courseId && !editing && (startedFor === courseId || params.get('build') === '1'));
  const sectionParts = useSectionPartsOffer();
  const courseSections = useCourseSectionsOffer();
  const lang = path.split('/')[1] === 'ar' ? 'ar' : 'en';
  // Course creation happens in the chat: the workspace stays empty until the course exists.
  const creatingCourse = /\/teacher\/courses\/new\/?$/.test(path);
  useEffect(() => {
    if (creatingCourse) window.dispatchEvent(new Event('m3:show-chat'));
  }, [creatingCourse]);

  const start = () => {
    if (!courseId) return;
    setStartedFor(courseId);
    window.dispatchEvent(new Event('m3:show-chat'));
    if (!teacherCourseHome(path, courseId)) router.push(teacherCourseHref(path, courseId));
  };

  const startEdit = () => {
    if (!courseSections?.items.length) return;
    window.dispatchEvent(new Event('m3:show-chat'));
    if (courseSections.items.length === 1) {
      const only = courseSections.items[0];
      if (only) courseSections.open(only.id);
      return;
    }
    setTool((x) => (x === 'pickSection' ? null : 'pickSection'));
  };

  if (preview && preview.sectionId === sectionId) {
    return (
      <LearningSession
        key={`${preview.sectionId}:${preview.source}:${preview.part ?? 'all'}`}
        t={learning}
        sectionId={preview.sectionId}
        source={preview.source}
        part={preview.part}
        onExit={() => setPreview(null)}
        onWholeSection={() => setPreview({ sectionId: preview.sectionId, source: preview.source })}
      />
    );
  }
  if (creatingCourse) return <CourseCreateChat key={path} t={courses} chat={chat} lang={lang} />;
  if (building && courseId) {
    return <SectionCreateChat t={courses} chat={chat} courseId={courseId} onLeave={() => setStartedFor(null)} />;
  }
  const pills = [
    ...(courseId ? [{ label: courses.addSection, onClick: start }] : []),
    ...(courseId && !editing && courseSections?.items.length ? [{ label: courses.editSection, onClick: startEdit }] : []),
  ];
  const toggle = (x: SectionChatTool) => setTool((cur) => (cur === x ? null : x));
  // Timeline design: one action card while a section is open; Add part sits at the end of the timeline.
  const header =
    editing && sectionParts ? (
      <SectionChatHeader
        course={sectionParts.courseTitle}
        title={sectionParts.sectionTitle ?? sectionParts.settings.title}
        draft={
          sectionParts.acceptDraft && sectionParts.discardDraft
            ? {
                unsaved: courses.draftUnsavedShort.replace('{n}', String(sectionParts.parts.length)),
                discard: courses.discardDraft,
                save: courses.saveShort,
                more: courses.moreActions,
                busy: sectionParts.busy,
                onDiscard: () => void sectionParts.discardDraft?.(),
                onSave: () => void sectionParts.acceptDraft?.(),
              }
            : undefined
        }
      />
    ) : undefined;
  const card: SectionActions | undefined =
    editing && sectionParts
      ? {
        actions: [
          ...(courseId ? [{ label: courses.addSection, icon: Plus, onClick: start }] : []),
          {
            label: courses.actPreview,
            icon: GraduationCap,
            disabled: !sectionParts.parts.length || sectionParts.busy || !sectionId,
            onClick: () => sectionId && setPreview({ sectionId, source: sectionParts.acceptDraft ? 'draft' : 'saved' }),
          },
          { label: courses.actRegenerate, icon: RefreshCw, disabled: !sectionParts.regenerate || sectionParts.busy, onClick: () => void sectionParts.regenerate?.() },
          { label: courses.actAssessment, icon: ClipboardList, pressed: tool === 'assessment', onClick: () => toggle('assessment') },
          { label: courses.actSettings, icon: Settings2, pressed: tool === 'settings', onClick: () => toggle('settings') },
        ],
      }
      : undefined;
  const shownTool = editing ? (tool === 'pickSection' ? null : tool) : tool === 'pickSection' ? tool : null;
  const welcome = {
    name: name.split(/\s+/)[0] ?? name,
    suggestions: [
      { title: chat.sugCourse, sub: chat.sugCourseSub, icon: BookOpen, tone: 'bg-brand-soft text-brand', href: `/${lang}/teacher/courses/new` },
      { title: chat.sugExam, sub: chat.sugExamSub, icon: ClipboardList, tone: 'bg-amber-soft text-[#7A4E06]', href: `/${lang}/teacher/exams` },
      { title: chat.sugGrade, sub: chat.sugGradeSub, icon: ClipboardCheck, tone: 'bg-success-soft text-success', prompt: chat.sugGradePrompt },
      { title: chat.sugClasses, sub: chat.sugClassesSub, icon: Users, tone: 'bg-violet-soft text-violet', prompt: chat.sugClassesPrompt },
    ],
  };
  return <ChatPanel t={chat} role="teacher" extraPills={pills} actions={card} header={header} welcome={welcome} sectionTool={shownTool} onSectionTool={setTool} />;
}
