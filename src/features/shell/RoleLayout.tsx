import 'server-only';
import { Suspense, type ReactNode } from 'react';
import { ChatUserProvider } from '@/components/chat-message';
import { ChatPanel } from '@/features/chat/ChatPanel';
import { TeacherAssistant } from './TeacherAssistant';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { homeFor, requireRole, type Role } from '@/lib/session';
import { AppShell } from './AppShell';
import { navFor } from './nav-items';

/**
 * Shared 3-panel layout for a role area. requireRole is a UX redirect; the backend authorizes every call.
 * `role` is the area: 'any' for pages every signed-in user shares; admins also use the teacher area for their own
 * courses. The navigation always follows the user's own role. `chat` replaces the default assistant panel.
 */
export async function RoleLayout({ lang, role, chat, children }: { lang: Locale; role: Role | 'any'; chat?: ReactNode; children: ReactNode }) {
  const user = await requireRole(lang, role === 'teacher' ? ['teacher', 'admin', 'organization'] : role);
  const d = await getDictionary(lang);
  const roleLabel = { admin: d.nav.adminSpace, teacher: d.nav.teacherSpace, student: d.nav.studentSpace, organization: d.nav.organizationSpace }[user.role];

  return (
    <AppShell
      lang={lang}
      t={{ shell: d.shell, nav: d.nav, signOut: d.auth.signOut }}
      user={{ displayName: user.displayName, role: user.role }}
      roleLabel={roleLabel}
      nav={navFor(user.role, lang, d.nav)}
      homeHref={homeFor(lang, user.role)}
      chat={
        <ChatUserProvider name={user.displayName}>
          <Suspense>
            {chat ?? (role === 'teacher' || role === 'organization' ? <TeacherAssistant chat={d.chat} courses={d.courses} learning={d.learning} exercises={d.exercises} exams={d.exams} name={user.displayName} /> : <ChatPanel t={d.chat} role={user.role} />)}
          </Suspense>
        </ChatUserProvider>
      }
    >
      {children}
    </AppShell>
  );
}
