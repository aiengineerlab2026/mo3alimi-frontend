'use client';

import { Eye, EyeOff, KeyRound, Loader2, Save, X } from 'lucide-react';
import { useActionState, useState } from 'react';
import { Field, FormAlert } from '@/components/form-fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Dictionary } from '@/i18n/get-dictionary';
import { changePasswordAction, updateProfileAction, type AccountState } from './actions';
import type { Profile } from './schemas';

type T = Dictionary['settings'];
type Errors = Dictionary['auth']['errors'];
const card = 'flex max-w-xl flex-col gap-3 rounded-2xl border border-line bg-surface p-4';

export function AccountSettings({ t, errors, profile }: { t: T; errors: Errors; profile: Profile }) {
  const errorText = (code?: string) => (code ? ((errors as Record<string, string>)[code] ?? errors.UNKNOWN) : null);
  return (
    <div className="flex flex-col gap-4">
      <ProfileForm t={t} profile={profile} errorText={errorText} />
      <PasswordForm t={t} errorText={errorText} />
    </div>
  );
}

function ProfileForm({ t, profile, errorText }: { t: T; profile: Profile; errorText: (c?: string) => string | null }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(updateProfileAction, {});
  const [email, setEmail] = useState(profile.email ?? '');
  const emailChanged = email.trim().toLowerCase() !== (profile.email ?? '');
  return (
    <form action={action} className={card} aria-labelledby="settings-profile">
      <h2 id="settings-profile" className="flex items-baseline gap-2 text-base font-semibold">
        {t.profile}
        {/* The username signs you in and can't change: shown, not edited. */}
        <span className="text-[13px] font-normal text-subtle" dir="ltr" title={t.username}>
          @{profile.username}
        </span>
      </h2>
      {state.error ? <FormAlert>{errorText(state.error)}</FormAlert> : state.ok ? <FormAlert tone="success">{t.saved}</FormAlert> : null}
      <Field label={t.name} name="displayName" defaultValue={profile.displayName} required maxLength={80} autoComplete="name" dir="auto" />
      <Field label={t.email} name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} autoComplete="email" dir="ltr" />
      {emailChanged ? <SecretField label={t.emailPassword} hint={t.emailPasswordHint} name="currentPassword" autoComplete="current-password" required t={t} /> : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending} className="h-10 rounded-xl">
          {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Save aria-hidden="true" />}
          {t.save}
        </Button>
      </div>
    </form>
  );
}

function PasswordForm({ t, errorText }: { t: T; errorText: (c?: string) => string | null }) {
  const [state, action, pending] = useActionState<AccountState, FormData>(changePasswordAction, {});
  const [open, setOpen] = useState(false);
  // Close the form after each success; the attempt count changes only then.
  const [seen, setSeen] = useState(state.ok);
  if (state.ok !== seen) {
    setSeen(state.ok);
    setOpen(false);
  }
  return (
    <section className={card} aria-labelledby="settings-password">
      <h2 id="settings-password" className="text-base font-semibold">
        {t.password}
      </h2>
      {state.error && open ? <FormAlert>{errorText(state.error)}</FormAlert> : state.ok && !open ? <FormAlert tone="success">{t.passwordSaved}</FormAlert> : null}
      {open ? (
        <form action={action} className="flex flex-col gap-3">
          <SecretField label={t.currentPassword} name="currentPassword" autoComplete="current-password" required t={t} />
          <SecretField label={t.newPassword} hint={t.newPasswordHint} name="password" autoComplete="new-password" required minLength={12} maxLength={128} t={t} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} className="h-10 rounded-xl">
              <X aria-hidden="true" />
              {t.cancel}
            </Button>
            <Button type="submit" disabled={pending} className="h-10 rounded-xl">
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
              {t.savePassword}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex items-center gap-3">
          {/* The real password is never sent to the browser: this is a fixed mask. */}
          <span className="flex-1 font-mono text-lg tracking-widest text-ink-muted" aria-label={t.password}>
            ••••••••••••
          </span>
          <Button type="button" variant="outline" onClick={() => setOpen(true)} className="h-10 rounded-xl">
            <KeyRound aria-hidden="true" />
            {t.change}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Masked password input with a show/hide toggle. */
function SecretField({ label, hint, name, t, ...props }: { label: string; hint?: string; name: string; t: T } & React.ComponentProps<typeof Input>) {
  const [shown, setShown] = useState(false);
  const id = `f-${name}`;
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input id={id} name={name} type={shown ? 'text' : 'password'} dir="ltr" aria-describedby={hint ? `${id}-hint` : undefined} className="h-11 rounded-xl border-[1.5px] ps-4 pe-11 text-base" {...props} />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={shown ? t.hide : t.show}
          aria-pressed={shown}
          onClick={() => setShown((s) => !s)}
          className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded-lg text-ink-muted"
        >
          {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
