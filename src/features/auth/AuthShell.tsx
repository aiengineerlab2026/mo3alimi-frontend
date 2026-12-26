'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { GrowingBook, Logo } from '@/components/brand/Logo';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import type { Dictionary } from '@/i18n/get-dictionary';

type T = Dictionary['auth'];

/** "Clean split + product preview" design: white form panel at the start, navy brand panel at the end (hidden < 900px). */
export function AuthShell({ t, lang, title, subtitle, children }: { t: T; lang: string; title: string; subtitle?: string; children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-dvh gap-3 overflow-hidden bg-surface p-3 min-[900px]:h-dvh">
      <main className="flex w-full flex-col rounded-[28px] bg-panel px-5 py-5 sm:px-10 sm:py-6 [@media(max-height:760px)]:py-3 min-[900px]:w-[620px] min-[900px]:flex-none min-[900px]:overflow-y-auto">
        <header className="flex items-center justify-between gap-3">
          <Link href={`/${lang}`} className="rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <Logo size="lg" />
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
      </main>
      <aside className="relative hidden flex-1 flex-col justify-between overflow-hidden rounded-[28px] bg-hero px-13 py-12 text-white min-[900px]:flex">
        <div aria-hidden="true" className="absolute -end-30 -top-35 size-[520px] rounded-full bg-brand opacity-60" />
        <div aria-hidden="true" className="relative self-end opacity-25">
          <GrowingBook size={240} color="#FFFFFF" />
        </div>
        <div className="relative flex flex-col gap-3.5">
          <h2 className="max-w-[560px] text-[clamp(30px,4.6vh,40px)] leading-[1.15] font-bold tracking-tight">{t.bannerTitle}</h2>
          <p className="max-w-[520px] text-base leading-normal text-[#C9D6F5]">{t.bannerSub}</p>
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {t.chips.map((c) => (
              <li key={c} className="rounded-full bg-white/10 px-3 py-1.5 text-[13px]">
                {c}
              </li>
            ))}
          </ul>
        </div>
      </aside>
    </div>
  );
}
