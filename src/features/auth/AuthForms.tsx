'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from 'cn';
import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { ArrowRight, AtSign, BookOpen, Check, Eye, EyeOff, GraduationCap, KeyRound, Lock, LogIn, Mail, Send, User, UserPlus } from 'lucide-react';
import { Field, FormAlert, SubmitButton } from '@/components/form-fields';
import { Label } from '@/components/ui/label';
import { AuthShell } from './AuthShell';
import { passwordScore } from './password-score';
import type { Dictionary } from '@/i18n/get-dictionary';
import { changePasswordAction, forgotPasswordAction, loginAction, registerAction, resetPasswordAction, type FormState } from './actions';

type T = Dictionary['auth'];
const errorText = (t: T, code?: string) => (code ? ((t.errors as Record<string, string>)[code] ?? t.errors.UNKNOWN) : null);

export function LoginForm({ t, lang }: { t: T; lang: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  return (
    <AuthShell t={t} lang={lang} title={t.signInTitle} subtitle={t.signInSub}>
      <form action={action} className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
        <input type="hidden" name="lang" value={lang} />
        {state.error ? <FormAlert>{errorText(t, state.error)}</FormAlert> : null}
        <Field label={t.username} icon={User} name="username" autoComplete="username" required maxLength={254} />
        <PasswordField t={t} autoComplete="current-password" />
        <Link href={`/${lang}/forgot-password`} className="self-end text-sm text-brand hover:underline">
          {t.forgot}
        </Link>
        <SubmitButton icon={LogIn} pending={pending}>{pending ? t.signingIn : t.signIn}</SubmitButton>
        <p className="flex items-center gap-2.5 text-[12.5px] text-subtle" aria-hidden="true">
          <span className="h-px flex-1 bg-line" />
          {t.or}
          <span className="h-px flex-1 bg-line" />
        </p>
        <Link href={`/${lang}/register`} className={cn(buttonVariants({ variant: 'outline' }), 'h-[46px] rounded-[14px] border-[1.5px] text-sm font-medium')}>
          <UserPlus aria-hidden="true" />
          {t.createAccount}
        </Link>
        <Link href={`/${lang}`} className="inline-flex items-center justify-center gap-1 text-center text-[13.5px] font-medium text-brand hover:underline">
          {t.browseGuest}
          <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      </form>
    </AuthShell>
  );
}

const BAR = ['bg-danger', 'bg-danger', 'bg-amber', 'bg-success', 'bg-success'] as const;

function PasswordField({ t, autoComplete, strength }: { t: T; autoComplete: string; strength?: boolean }) {
  const [show, setShow] = useState(false);
  const [value, setValue] = useState('');
  const score = passwordScore(value);
  const fresh = autoComplete === 'new-password';
  return (
    <div className="flex flex-col gap-1.5">
      <Field
        label={t.password}
        icon={Lock}
        name="password"
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        required
        minLength={fresh ? 12 : undefined}
        maxLength={128}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        hint={fresh ? t.passwordHint : undefined}
        end={
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? t.hidePassword : t.showPassword}
            aria-pressed={show}
            className="rounded-lg text-subtle hover:bg-transparent hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {show ? <EyeOff className="size-[17px]" aria-hidden="true" /> : <Eye className="size-[17px]" aria-hidden="true" />}
          </Button>
        }
      />
      {strength && value ? (
        <div className="flex items-center gap-2" aria-live="polite">
          <span className="flex flex-1 gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={`h-1 flex-1 rounded-sm ${i <= score ? BAR[score] : 'bg-line'}`} />
            ))}
          </span>
          <span className="text-xs font-medium text-ink-muted">{t.strength[score - 1]}</span>
        </div>
      ) : null}
    </div>
  );
}

const ROLES = [
  { value: 'teacher', Icon: BookOpen },
  { value: 'student', Icon: GraduationCap },
  // ponytail: organization sign-up is off for now (the backend refuses it too); add { value: 'organization', Icon: Building2 } back to reopen it.
] as const;
const SUBMIT = { teacher: 'registerTeacher', student: 'registerStudent' } as const;

export function RegisterForm({ t, lang }: { t: T; lang: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  const [role, setRole] = useState<(typeof ROLES)[number]['value']>('teacher');
  return (
    <AuthShell t={t} lang={lang} title={t.registerTitle} subtitle={t.registerSub}>
      <form action={action} className="flex flex-col gap-3 [@media(max-height:760px)]:gap-2">
        <input type="hidden" name="lang" value={lang} />
        {state.error ? <FormAlert>{errorText(t, state.error)}</FormAlert> : null}
        <fieldset>
          <legend className="sr-only">{t.iAm}</legend>
          {/* Native radios on purpose: Base UI's RadioGroup server-renders inline styles, which our nonce CSP blocks. */}
          <div className="flex rounded-[14px] bg-surface p-1">
            {ROLES.map(({ value, Icon }) => (
              <Label
                key={value}
                className="h-11 flex-1 cursor-pointer justify-center gap-2 rounded-[11px] text-sm font-normal text-ink-muted has-checked:bg-panel has-checked:font-semibold has-checked:text-brand has-checked:shadow-card has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
              >
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                <Icon className="size-[17px]" aria-hidden="true" />
                {t[`${value}Tab`]}
              </Label>
            ))}
          </div>
        </fieldset>
        <p className="flex items-center gap-1.5 text-[13px] text-subtle" aria-live="polite">
          <Check className="size-3.5 flex-none text-success" aria-hidden="true" />
          {t[`${role}Hint`]}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t.displayName} icon={UserPlus} name="displayName" autoComplete="name" required maxLength={80} />
          <Field label={t.chooseUsername} icon={AtSign} name="username" autoComplete="username" required pattern="[A-Za-z0-9_.\-]{3,32}" />
        </div>
        <Field label={t.email} icon={Mail} name="email" type="email" autoComplete="email" required maxLength={254} />
        <PasswordField t={t} autoComplete="new-password" strength />
        <SubmitButton icon={UserPlus} pending={pending}>{pending ? t.registering : t[SUBMIT[role]]}</SubmitButton>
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
