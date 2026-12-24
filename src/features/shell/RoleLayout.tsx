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

/** Shared 3-panel layout for a role area. requireRole is a UX redirect; the backend authorizes every call. */
export async function RoleLayout({ lang, role, children }: { lang: Locale; role: Role; children: ReactNode }) {
  const user = await requireRole(lang, role);
  const d = await getDictionary(lang);
  const roleLabel = { admin: d.nav.adminSpace, teacher: d.nav.teacherSpace, student: d.nav.studentSpace }[role];

  return (
    <AppShell
      lang={lang}
      t={{ shell: d.shell, nav: d.nav, signOut: d.auth.signOut }}
      user={{ displayName: user.displayName, role: user.role }}
      roleLabel={roleLabel}
      nav={navFor(role, lang, d.nav)}
      homeHref={homeFor(lang, role)}
      chat={
        <ChatUserProvider name={user.displayName}>
          <Suspense>
            {role === 'teacher' ? <TeacherAssistant chat={d.chat} courses={d.courses} learning={d.learning} name={user.displayName} /> : <ChatPanel t={d.chat} role={role} />}
          </Suspense>
        </ChatUserProvider>
      }
    >
      {children}
    </AppShell>
  );
}
