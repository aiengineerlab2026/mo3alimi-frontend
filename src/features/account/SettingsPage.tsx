import { Page, PageHeader } from '@/components/page-layout';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { authedFetch } from '@/lib/session';
import { AccountSettings } from './AccountSettings';
import { profileSchema } from './schemas';

/** The signed-in user's own account. The backend scopes /auth/profile to the session; no id is sent. */
export async function SettingsPage({ lang }: { lang: Locale }) {
  const [dict, profile] = await Promise.all([getDictionary(lang), authedFetch('/api/v1/auth/profile', profileSchema)]);
  return (
    <Page>
      <PageHeader title={dict.settings.title}>{dict.settings.intro}</PageHeader>
      <AccountSettings t={dict.settings} errors={dict.auth.errors} profile={profile} />
    </Page>
  );
}
