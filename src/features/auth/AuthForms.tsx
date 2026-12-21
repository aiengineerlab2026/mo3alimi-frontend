'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { BookOpen, GraduationCap, KeyRound, LogIn, Send, UserPlus } from 'lucide-react';
import { Field, FormAlert, SubmitButton } from '@/components/form-fields';
import { Label } from '@/components/ui/label';
import { AuthShell } from './AuthShell';
import type { Dictionary } from '@/i18n/get-dictionary';
import { changePasswordAction, forgotPasswordAction, loginAction, registerAction, resetPasswordAction, type FormState } from './actions';

type T = Dictionary['auth'];
const errorText = (t: T, code?: string) => (code ? ((t.errors as Record<string, string>)[code] ?? t.errors.UNKNOWN) : null);

export function LoginForm({ t, lang }: { t: T; lang: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <AuthShell t={t} lang={lang} title={t.signInTitle} subtitle={t.signInSub} centered>
      <form action={action} className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
        <input type="hidden" name="lang" value={lang} />
        {state.error ? <FormAlert>{errorText(t, state.error)}</FormAlert> : null}
        <Field label={t.username} name="username" autoComplete="username" required maxLength={254} />
        <Field label={t.password} name="password" type="password" autoComplete="current-password" required maxLength={128} />
        <Link href={`/${lang}/forgot-password`} className="self-end text-sm text-brand hover:underline">
          {t.forgot}
        </Link>
        <SubmitButton icon={LogIn} pending={pending}>{pending ? t.signingIn : t.signIn}</SubmitButton>
        <p className="text-center text-sm text-subtle">
          {t.noAccount}{' '}
          <Link href={`/${lang}/register`} className="font-medium text-brand hover:underline">
            {t.createAccount}
          </Link>
        </p>
        <Link href={`/${lang}`} className="text-center text-sm text-brand hover:underline">
          {t.browseGuest}
        </Link>
      </form>
    </AuthShell>
  );
}

const ROLES = [
  { value: 'teacher', Icon: BookOpen },
  { value: 'student', Icon: GraduationCap },
] as const;

export function RegisterForm({ t, lang }: { t: T; lang: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  const [role, setRole] = useState<(typeof ROLES)[number]['value']>('teacher');
  return (
    <AuthShell t={t} lang={lang} title={t.registerTitle}>
      <form action={action} className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
        <input type="hidden" name="lang" value={lang} />
        {state.error ? <FormAlert>{errorText(t, state.error)}</FormAlert> : null}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">{t.iAm}</legend>
          {/* Native radios on purpose: Base UI's RadioGroup server-renders inline styles, which our nonce CSP blocks. */}
          <div className="grid grid-cols-2 gap-3">
            {ROLES.map(({ value, Icon }) => (
              <Label
                key={value}
                className="relative grid cursor-pointer grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1 rounded-2xl border-[1.5px] border-line px-3.5 py-3 font-normal has-checked:border-2 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                <Icon className="size-[22px] text-brand" strokeWidth={1.6} aria-hidden="true" />
                <span className="text-base font-semibold">{t[value]}</span>
                <span className="col-span-2 text-[13px] leading-[1.4] text-ink-muted">{t[`${value}Hint`]}</span>
              </Label>
            ))}
          </div>
        </fieldset>
        <Field label={t.displayName} name="displayName" autoComplete="name" required maxLength={80} />
        <Field label={t.chooseUsername} name="username" autoComplete="username" required pattern="[A-Za-z0-9_.\-]{3,32}" />
        <Field label={t.email} name="email" type="email" autoComplete="email" required maxLength={254} />
        <Field label={t.password} hint={t.passwordHint} name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
        <SubmitButton icon={UserPlus} pending={pending}>{pending ? t.registering : role === 'teacher' ? t.registerTeacher : t.registerStudent}</SubmitButton>
        <p className="text-center text-sm text-subtle">
          {t.haveAccount}{' '}
          <Link href={`/${lang}/login`} className="font-medium text-brand hover:underline">
            {t.signIn}
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}

export function ForgotForm({ t, lang }: { t: T; lang: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(forgotPasswordAction, {});
  return (
    <AuthShell t={t} lang={lang} title={t.forgotTitle} subtitle={t.forgotSub}>
      {state.ok ? (
        <FormAlert tone="success">{t.forgotDone}</FormAlert>
      ) : (
        <form action={action} className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
          {state.error ? <FormAlert>{errorText(t, state.error)}</FormAlert> : null}
          <Field label={t.email} name="email" type="email" autoComplete="email" required />
          <SubmitButton icon={Send} pending={pending}>{t.sendLink}</SubmitButton>
        </form>
      )}
      <Link href={`/${lang}/login`} className="mt-4 block text-center text-sm text-brand hover:underline">
        {t.backToSignIn}
      </Link>
    </AuthShell>
  );
}

export function ResetForm({ t, lang }: { t: T; lang: string }) {
  // The token travels in the URL fragment, so it never reaches server logs, proxies or Referer headers.
  // Read it once into a ref, then strip it from the address bar.
  const token = useRef('');
  useEffect(() => {
    token.current = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
    if (token.current) history.replaceState(null, '', window.location.pathname);
  }, []);
  const [state, action, pending] = useActionState<FormState, FormData>(resetPasswordAction, {});
  const submit = (fd: FormData) => {
    fd.set('token', token.current);
    action(fd);
  };
  return (
    <AuthShell t={t} lang={lang} title={t.resetTitle}>
      {state.ok ? (
        <FormAlert tone="success">{t.resetDone}</FormAlert>
      ) : (
        <form action={submit} className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
          {state.error ? <FormAlert>{errorText(t, state.error)}</FormAlert> : null}
          <Field label={t.newPassword} name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
          <SubmitButton icon={KeyRound} pending={pending}>{t.save}</SubmitButton>
        </form>
      )}
      <Link href={`/${lang}/login`} className="mt-4 block text-center text-sm text-brand hover:underline">
        {t.backToSignIn}
      </Link>
    </AuthShell>
  );
}

export function ChangePasswordForm({ t, lang }: { t: T; lang: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changePasswordAction, {});
  return (
    <AuthShell t={t} lang={lang} title={t.changeTitle} subtitle={t.changeSub}>
      <form action={action} className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
        <input type="hidden" name="lang" value={lang} />
        {state.error ? <FormAlert>{errorText(t, state.error)}</FormAlert> : null}
        <Field label={t.currentPassword} name="currentPassword" type="password" autoComplete="current-password" required />
        <Field label={t.newPassword} name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
        <SubmitButton icon={KeyRound} pending={pending}>{t.save}</SubmitButton>
      </form>
    </AuthShell>
  );
}
