import { AudioLines, UserRound } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { Page, PageHeader } from '@/components/page-layout';
import { getVoice } from '@/features/courses/server';
import { VoiceSetup } from '@/features/courses/VoiceSetup';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch, getUser } from '@/lib/session';
import { AccountSettings } from './AccountSettings';
import { profileSchema } from './schemas';

/** The signed-in user's own account. The backend scopes /auth/profile and /voice to the session; no id is sent. */
export async function SettingsPage({ lang, tab }: { lang: Locale; tab?: string }) {
  const [dict, user] = await Promise.all([getDictionary(lang), getUser()]);
  // Only teachers narrate courses (and the provider requires an adult speaker).
  const voice = user?.role === 'teacher' || user?.role === 'organization' ? await getVoice() : null;
  const onVoice = tab === 'voice' && !!voice?.available;
  const base = `/${lang}/${user?.role ?? 'teacher'}/settings`;
  const tabs = [
    { key: 'account', href: base, label: dict.settings.profile, icon: UserRound, current: !onVoice },
    ...(voice?.available ? [{ key: 'voice', href: `${base}?tab=voice`, label: dict.courses.voice.narrationVoice, icon: AudioLines, current: onVoice }] : []),
  ];
  return (
    <Page>
      <PageHeader title={dict.settings.title}>{dict.settings.intro}</PageHeader>
      {tabs.length > 1 ? (
        <nav aria-label={dict.settings.title} className="mb-5 flex flex-wrap gap-1 self-start rounded-2xl bg-field p-1">
          {tabs.map(({ key, href, label, icon: Icon, current }) => (
            <Link
              key={key}
              href={href}
              aria-current={current ? 'page' : undefined}
              className={cn('flex h-9 flex-none items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-white', current && 'bg-white text-brand shadow-card')}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
      ) : null}
      {onVoice && voice ? (
        <section aria-labelledby="settings-voice" className="flex max-w-2xl flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
          <h2 id="settings-voice" className="text-base font-semibold">
            {dict.courses.voice.title}
          </h2>
          <VoiceSetup t={dict.courses} lang={lang} initial={voice} />
        </section>
      ) : (
        <AccountSettings t={dict.settings} errors={dict.auth.errors} profile={await authedFetch('/api/v1/auth/profile', profileSchema)} />
      )}
    </Page>
  );
}
