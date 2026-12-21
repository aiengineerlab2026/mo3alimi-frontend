import 'server-only';
import { Suspense, type ReactNode } from 'react';
import { z } from 'zod';
import { ChatPanel } from '@/features/chat/ChatPanel';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch, homeFor, requireRole, type Role } from '@/lib/session';
import { AppShell } from './AppShell';
import { navFor } from './nav-items';

const recentSchema = z.object({ items: z.array(z.object({ id: z.string(), title: z.string() })) });

/** Shared 3-panel layout for a role area. requireRole is a UX redirect; the backend authorizes every call. */
export async function RoleLayout({ lang, role, children }: { lang: Locale; role: Role; children: ReactNode }) {
  const user = await requireRole(lang, role);
  const [d, recent] = await Promise.all([
    getDictionary(lang),
    authedFetch('/api/v1/conversations?limit=8', recentSchema).then((r) => r.items, () => []),
  ]);
  const roleLabel = { admin: d.nav.adminSpace, teacher: d.nav.teacherSpace, student: d.nav.studentSpace }[role];
  const suggestions = role === 'teacher' ? [d.workspace.q1, d.workspace.q2, d.workspace.q3] : [];

  return (
    <AppShell
      lang={lang}
      t={{ shell: d.shell, nav: d.nav, signOut: d.auth.signOut }}
      user={{ displayName: user.displayName, role: user.role }}
      roleLabel={roleLabel}
      nav={navFor(role, lang, d.nav)}
      recent={recent.map((c) => ({ id: c.id, title: c.title || d.chat.newChat }))}
      homeHref={homeFor(lang, role)}
      chat={
        <Suspense>
          <ChatPanel t={d.chat} role={role} suggestions={suggestions} />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}
