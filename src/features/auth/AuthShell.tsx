'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { GrowingBook, Logo } from '@/components/brand/Logo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import type { Dictionary } from '@/i18n/get-dictionary';

type T = Dictionary['auth'];

/** "Centred logo" design: white form panel at the start, blue brand panel with the logo tile at the end (hidden < 900px). */
export function AuthShell({ t, lang, title, subtitle, children }: { t: T; lang: string; title: string; subtitle?: string; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-dvh gap-3 overflow-hidden bg-surface p-3 min-[900px]:h-dvh">
      <main className="flex w-full flex-col rounded-[28px] bg-panel px-5 py-5 sm:px-10 sm:py-6 [@media(max-height:760px)]:py-3 min-[900px]:w-[620px] min-[900px]:flex-none min-[900px]:overflow-y-auto">
        <header className="flex items-center justify-between gap-3">
          <Link href={`/${lang}`} className="rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <Logo size="md" />
          </Link>
          <div className="relative z-50">
            <LanguageSwitcher lang={lang} pathname={pathname} label={t.language} />
          </div>
        </header>
        <div className="flex flex-1 items-center justify-center py-4 [@media(max-height:760px)]:py-2">
          <div className="flex w-full max-w-[440px] flex-col gap-3.5 [@media(max-height:760px)]:gap-2.5">
            <div className="flex flex-col gap-1.5">
              <h1 className="text-[28px] font-bold tracking-tight sm:text-[32px]">{title}</h1>
              {subtitle ? <p className="text-[15px] text-subtle">{subtitle}</p> : null}
            </div>
            {children}
          </div>
        </div>
        <p className="text-center text-xs text-subtle">{t.copyright.replace('{year}', String(new Date().getFullYear()))}</p>
      </main>
      <aside className="relative hidden flex-1 flex-col overflow-hidden rounded-[28px] bg-[radial-gradient(90%_80%_at_50%_35%,var(--brand)_0%,var(--hero)_70%)] px-12 py-11 text-white min-[900px]:flex">
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/.06)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/.06)_1px,transparent_1px)] bg-size-[40px_40px]" />
        <div className="relative flex flex-1 flex-col items-center justify-center gap-[22px] text-center">
          <span aria-hidden="true" className="mb-2 flex size-[120px] items-center justify-center rounded-[34px] bg-white text-brand shadow-[0_30px_60px_-20px_rgb(0_0_0/.6),0_0_0_14px_rgb(255_255_255/.08),0_0_0_30px_rgb(255_255_255/.04)] [@media(max-height:760px)]:size-24">
            <GrowingBook size={72} />
          </span>
          <h2 className="max-w-[560px] text-[clamp(32px,5.2vh,46px)] leading-[1.1] font-bold tracking-[-0.02em]">{t.bannerTitle}</h2>
          <p className="max-w-[480px] text-base leading-[1.55] text-white/80">{t.bannerSub}</p>
          <ul className="flex flex-wrap justify-center gap-2">
            {t.chips.map((c) => (
              <li key={c} className="inline-flex h-[34px] items-center rounded-full bg-white/12 px-3.5 text-[13.5px]">
                {c}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
