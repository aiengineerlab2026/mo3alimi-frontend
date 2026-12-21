'use client';

import { BookOpenText, Check, Globe, MessageCircleQuestion } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { GrowingBook, Logo } from '@/components/brand/Logo';
import type { Dictionary } from '@/i18n/get-dictionary';

type T = Dictionary['auth'];
const FEATURE_ICONS = [BookOpenText, Check, MessageCircleQuestion];

/** Split auth layout from the "Arabic first (RTL)" design: form panel at the start, brand banner at the end (hidden < 900px). */
export function AuthShell({ t, lang, title, subtitle, centered, children }: { t: T; lang: string; title: string; subtitle?: string; centered?: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const other = lang === 'ar' ? 'en' : 'ar';
  const switchHref = pathname.replace(/^\/(ar|en)(?=\/|$)/, `/${other}`);
  return (
    <div className="flex min-h-dvh gap-3 bg-surface p-3 min-[900px]:h-dvh">
      <main className="flex w-full flex-col rounded-[28px] bg-white px-5 py-5 sm:px-9 sm:py-6 [@media(max-height:760px)]:py-3 min-[900px]:max-w-[560px] min-[900px]:flex-none min-[900px]:overflow-y-auto">
        <header className="flex items-center justify-between gap-3">
          <Link href={`/${lang}`} className="rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <Logo size="lg" />
          </Link>
          <Link
            href={switchHref}
            hrefLang={other}
            aria-label={t.switchLangLabel}
            className="flex h-10 items-center gap-2 rounded-[10px] px-3 text-[15px] hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Globe className="size-5" aria-hidden="true" />
            {t.switchLang}
          </Link>
        </header>
        <div className="flex flex-1 items-center justify-center py-4 [@media(max-height:760px)]:py-2">
          <div className="flex w-full max-w-[440px] flex-col gap-4 [@media(max-height:760px)]:gap-2.5">
            <div className={centered ? 'mb-2 flex flex-col gap-2 text-center' : 'flex flex-col gap-1.5'}>
              <h1 className={centered ? 'text-[32px] font-semibold sm:text-[38px]' : 'text-[28px] font-semibold sm:text-[32px]'}>{title}</h1>
              {subtitle ? <p className="text-base text-subtle">{subtitle}</p> : null}
            </div>
            {children}
          </div>
        </div>
      </main>
      <aside className="relative hidden flex-1 flex-col justify-end overflow-hidden rounded-[28px] bg-[#10296E] px-14 py-10 text-white min-[900px]:flex">
        <div aria-hidden="true" className="absolute -top-40 -end-[140px] size-[620px] rounded-full bg-[#1E46B4] opacity-55" />
        <div aria-hidden="true" className="absolute top-10 end-20 size-[300px] rounded-full bg-brand opacity-50" />
        <div aria-hidden="true" className="absolute -top-2.5 end-10 opacity-20">
          <GrowingBook size={460} color="#FFFFFF" />
        </div>
        <div className="relative flex flex-col gap-3">
          <h2 className="max-w-[720px] text-[clamp(30px,5.4vh,52px)] leading-[1.25] font-semibold">{t.bannerTitle}</h2>
          <p className="max-w-[640px] text-[17px] leading-normal text-[#D3DFFA]">{t.bannerSub}</p>
          <ul className="mt-3 flex flex-col gap-4">
            {t.features.map((f, i) => {
              const Icon = FEATURE_ICONS[i] ?? Check;
              return (
                <li key={f.title} className="flex items-start gap-4">
                  <span className="flex size-11 flex-none items-center justify-center rounded-full border border-white/20 bg-white/10">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col gap-1">
                    <strong className="text-[17px] font-semibold">{f.title}</strong>
                    <span className="max-w-[480px] text-sm leading-normal text-[#C9D6F5]">{f.body}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>
    </div>
  );
}
