import { GraduationCap, Star } from 'lucide-react';
import { cn } from 'cn';
import { GrowingBook } from '@/components/brand/Logo';
import type { Dictionary } from '@/i18n/get-dictionary';

/** Same list as the backend's CERTIFICATE_TEMPLATES; 'none' = the course gives no certificate. */
export const CERTIFICATE_TEMPLATES = ['none', 'classic', 'modern', 'minimal', 'playful', 'bilingual', 'heritage'] as const;
export type CertificateTemplate = (typeof CERTIFICATE_TEMPLATES)[number];
export type CertDesign = Exclude<CertificateTemplate, 'none'>;
export const CERT_DESIGNS = CERTIFICATE_TEMPLATES.filter((k): k is CertDesign => k !== 'none');

type L = Dictionary['community']['certificate'];
/** Both languages' labels: the bilingual and heritage designs always show English and Arabic. */
export type CertLabels = { en: L; ar: L };
export type CertData = { learner: string; course: string; teacher: string; lessons: number; number: string; date: Date };

// UTC, so a server render and the browser agree on the day.
const fmt = (d: Date, lang: 'ar' | 'en') => new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(d);

function Brand({ color, className }: { color: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <GrowingBook size={38} color={color} />
      <span className="flex flex-col items-start leading-tight">
        <b className="text-[17px]">Mo3alimi</b>
        <span lang="ar" dir="rtl" className="font-logo text-[15px] font-bold">
          معلمي
        </span>
      </span>
    </span>
  );
}

/** A signature line: the name above, the caption under. */
function Sign({ name, caption, className }: { name: string; caption: string; className?: string }) {
  return (
    <span className={cn('flex flex-col items-center gap-1.5', className)}>
      <span className="text-[18px] font-semibold italic" dir="auto">
        {name}
      </span>
      <span className="h-px w-48 bg-current opacity-40" />
      <span className="text-[13px] opacity-70">{caption}</span>
    </span>
  );
}

/**
 * One certificate, drawn at 1000×700 (the "Certificate designs" board). Tailwind classes only: the nonce CSP blocks inline styles.
 * Wrap it in CertFrame or CertThumb to scale it.
 */
export function CertificateArt({ design, lang, labels, d }: { design: CertDesign; lang: 'ar' | 'en'; labels: CertLabels; d: CertData }) {
  const t = labels[lang];
  const other = labels[lang === 'ar' ? 'en' : 'ar'];
  const date = fmt(d.date, lang);
  const id = t.idN.replace('{n}', d.number);
  const base = 'relative h-[700px] w-[1000px] overflow-hidden';
  if (design === 'classic')
    return (
      <div className={cn(base, 'bg-[#FFFDF7] p-[26px] text-[#2B2416]')}>
        <div className="flex size-full flex-col items-center border-[3px] border-double border-[#B88A2E] px-16 pt-10 pb-8 text-center outline-1 -outline-offset-[14px] outline-[#E5D3A8]">
          <Brand color="#7A4E06" className="text-[#7A4E06]" />
          <h1 className="mt-5 text-[54px] leading-tight font-semibold">{t.title}</h1>
          <p className="mt-2 text-[20px] italic opacity-75">{t.certifies}</p>
          <p className="mt-3 border-b border-[#D9C69A] px-8 pb-2 text-[48px] leading-tight font-semibold text-[#1A45AA]" dir="auto">
            {d.learner}
          </p>
          <p className="mt-4 text-[18px] opacity-75">{t.completed}</p>
          <p className="mt-2 text-[26px] font-bold" dir="auto">
            {d.course}
          </p>
          <span className="flex-1" />
          <div className="grid w-full grid-cols-3 items-end">
            <Sign name={d.teacher} caption={t.teacher} />
            <span className="mx-auto flex size-[120px] items-center justify-center rounded-full bg-radial from-[#F4C873] to-[#C9952F] ring-4 ring-[#E5C27A] ring-offset-4 ring-offset-[#FFFDF7]">
              <GrowingBook size={48} color="#7A4E06" />
            </span>
            <Sign name={date} caption={t.date} />
          </div>
        </div>
      </div>
    );
  if (design === 'modern')
    return (
      <div className={cn(base, 'flex bg-white text-[#141A26]')}>
        <div className="flex w-[290px] flex-none flex-col bg-linear-160 from-[#10296E] via-[#2456D6] via-70% to-[#7C5CD6] p-10 text-white">
          <Brand color="#FFFFFF" />
          <span className="flex-1" />
          <span className="text-[12px] font-semibold tracking-[.2em] uppercase opacity-80">{t.courseWord}</span>
          <strong className="mt-2 text-[24px] leading-snug" dir="auto">
            {d.course}
          </strong>
          <span className="mt-3 text-[14px] opacity-80">{t.lessonsN.replace('{n}', String(d.lessons))}</span>
        </div>
        <div className="flex flex-1 flex-col p-14">
          <span className="text-[14px] font-semibold tracking-[.2em] text-[#2456D6] uppercase">{t.title}</span>
          <span className="mt-10 text-[18px] text-[#5E6779]">{t.proudly}</span>
          <strong className="mt-2 text-[56px] leading-tight" dir="auto">
            {d.learner}
          </strong>
          <span className="mt-4 max-w-[520px] text-[18px] leading-relaxed text-[#5E6779]">{t.finishedAll}</span>
          <span className="flex-1" />
          <div className="flex items-end justify-between gap-6">
            <Sign name={d.teacher} caption={t.teacher} className="items-start" />
            <span className="flex flex-col items-end gap-1 text-[13px] text-[#5E6779]">
              <span>{t.issued}</span>
              <b className="text-[16px] text-[#141A26]">{date}</b>
              <span className="tabular-nums">{id}</span>
            </span>
          </div>
        </div>
      </div>
    );
  if (design === 'minimal')
    return (
      <div className={cn(base, 'flex flex-col bg-white px-[100px] py-[80px] text-[#141A26]')}>
        <div className="flex items-center justify-between">
          <Brand color="#2456D6" className="text-[#2456D6]" />
          <span className="text-[13px] text-[#5E6779] tabular-nums">{id}</span>
        </div>
        <span className="my-10 h-px bg-[#E3E7EE]" />
        <span className="text-[13px] tracking-[.3em] text-[#5E6779] uppercase">{t.word}</span>
        <p className="mt-4 text-[64px] leading-tight font-light" dir="auto">
          {d.learner}
        </p>
        <p className="mt-4 text-[20px] text-[#5E6779]">
          {t.completedShort} <b className="text-[#141A26]">{d.course}</b>
        </p>
        <span className="flex-1" />
        <div className="grid grid-cols-3 gap-6 text-[13px] text-[#5E6779]">
          {[
            [t.teacher, d.teacher],
            [t.date, date],
            [t.lessonsWord, String(d.lessons)],
          ].map(([k, v]) => (
            <span key={k} className="flex flex-col gap-1 border-t border-[#E3E7EE] pt-3">
              {k}
              <b className="text-[16px] text-[#141A26]" dir="auto">
                {v}
              </b>
            </span>
          ))}
        </div>
      </div>
    );
  if (design === 'playful')
    return (
      <div className={cn(base, 'bg-radial from-[#FFF8EA] to-[#FCEBC8] p-[28px] text-[#141A26]')}>
        {/* Confetti */}
        {['start-[70px] top-[60px] bg-[#2456D6]', 'end-[90px] top-[90px] bg-[#E9A23B]', 'start-[120px] bottom-[110px] bg-[#7C5CD6]', 'end-[140px] bottom-[80px] bg-[#1E7A44]', 'start-[460px] top-[48px] bg-[#E25D4A]', 'end-[300px] bottom-[50px] bg-[#2456D6]'].map((c) => (
          <span key={c} className={cn('absolute size-3.5 rounded-full', c)} />
        ))}
        <div className="flex size-full flex-col items-center justify-center rounded-[40px] border-[6px] border-dashed border-[#F1C36A] text-center">
          <span className="flex size-20 -rotate-6 items-center justify-center rounded-3xl bg-white shadow-card">
            <GrowingBook size={48} color="#2456D6" />
          </span>
          <span className="mt-5 flex gap-2 text-[#E9A23B]">
            {[0, 1, 2].map((i) => (
              <Star key={i} className="size-8 fill-current" aria-hidden="true" />
            ))}
          </span>
          <p className="mt-4 text-[52px] leading-tight font-bold text-[#2456D6]" dir="auto">
            {t.wellDone.replace('{name}', d.learner.split(' ')[0] ?? d.learner)}
          </p>
          <p className="mt-3 text-[22px]">
            {t.youFinished} <b dir="auto">{d.course}</b>
          </p>
          <span className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[15px] shadow-card">
            <GraduationCap className="size-5 text-[#2456D6]" aria-hidden="true" />
            <span>
              {t.signedBy} <b dir="auto">{d.teacher}</b> · {date}
            </span>
          </span>
        </div>
      </div>
    );
  if (design === 'bilingual') {
    const side = (x: L, l: 'ar' | 'en') => (
      <div lang={l} dir={l === 'ar' ? 'rtl' : 'ltr'} className="flex flex-col items-center gap-2 px-8 text-center">
        <span className="text-[14px] font-semibold tracking-[.15em] text-[#2456D6] uppercase">{x.title}</span>
        <span className="mt-3 text-[16px] text-[#5E6779]">{x.certifies}</span>
        <strong className="text-[36px] leading-tight text-[#10296E]" dir="auto">
          {d.learner}
        </strong>
        <span className="text-[16px] text-[#5E6779]">{x.completed}</span>
        <b className="text-[20px]" dir="auto">
          {d.course}
        </b>
      </div>
    );
    return (
      <div className={cn(base, 'bg-[#F7F9FD] p-[34px] text-[#141A26]')}>
        <div className="flex size-full flex-col overflow-hidden rounded-[20px] border-2 border-[#10296E] bg-white">
          <span className="h-2 flex-none bg-linear-to-r from-[#10296E] via-[#2456D6] to-[#E9A23B]" />
          <Brand color="#2456D6" className="mx-auto mt-8 text-[#2456D6]" />
          <div dir="ltr" className="grid flex-1 grid-cols-2 items-center">
            {side(labels.en, 'en')}
            <div className="border-s border-[#E3E7EE]">{side(labels.ar, 'ar')}</div>
          </div>
          <div dir="ltr" className="flex items-end justify-between gap-6 px-12 pb-8 text-[13px] text-[#5E6779]">
            <Sign name={d.teacher} caption={`${labels.en.teacher} · ${labels.ar.teacher}`} />
            <span className="flex flex-col items-center gap-1">
              <b className="text-[15px] text-[#141A26]">{fmt(d.date, 'en')}</b>
              <b lang="ar" className="text-[15px] text-[#141A26]">
                {fmt(d.date, 'ar')}
              </b>
            </span>
            <span className="tabular-nums">{labels.en.idN.replace('{n}', d.number)}</span>
          </div>
        </div>
      </div>
    );
  }
  // heritage
  return (
    <div className={cn(base, 'bg-[#0E2A5C] bg-[repeating-linear-gradient(45deg,#0E2A5C_0_14px,#16387A_14px_28px)] p-[24px] text-[#0E2A5C]')}>
      <div className="flex size-full flex-col items-center border-4 border-[#C9952F] bg-[#FFFCF3] px-20 pt-10 pb-8 text-center outline-2 -outline-offset-[12px] outline-[#E8D3A2]">
        <span className="flex size-14 rotate-45 items-center justify-center border-2 border-[#C9952F]">
          <GrowingBook size={30} color="#0E2A5C" className="-rotate-45" />
        </span>
        <span className="mt-5 text-[13px] font-semibold tracking-[.25em] text-[#C9952F]">
          MO3ALIMI · <span lang="ar">معلمي</span>
        </span>
        <span lang={lang === 'ar' ? 'en' : 'ar'} className="mt-3 text-[22px] font-semibold">
          {other.achievement}
        </span>
        <h1 className="text-[44px] leading-tight font-semibold">{t.achievement}</h1>
        <span className="my-4 h-[3px] w-40 bg-linear-to-r from-transparent via-[#C9952F] to-transparent" />
        <span className="text-[18px] text-[#5E6779]">{t.awardedTo}</span>
        <strong className="mt-1 text-[46px] leading-tight" dir="auto">
          {d.learner}
        </strong>
        <p className="mt-3 text-[18px] text-[#5E6779]">
          {t.forCompleting} <b className="text-[#0E2A5C]" dir="auto">{d.course}</b> {t.withDistinction}
        </p>
        <span className="flex-1" />
        <div className="grid w-full grid-cols-3 items-end text-[13px]">
          <Sign name={d.teacher} caption={t.teacher} />
          <span className="text-[#5E6779] tabular-nums">{id}</span>
          <Sign name={date} caption={t.date} />
        </div>
      </div>
    </div>
  );
}

// The 1000×700 art scaled from the start corner (logical, so RTL anchors on the right).
const anchor = 'absolute top-0 start-0 ltr:origin-top-left rtl:origin-top-right';

/**
 * The art scaled to fit its box in both directions, keeping 10:7: an SVG viewBox scales the HTML inside its foreignObject,
 * with no inline styles (the nonce CSP) and no fixed steps.
 */
export function CertFrame({ className, ...props }: Parameters<typeof CertificateArt>[0] & { className?: string }) {
  return (
    <svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid meet" role="img" aria-label={props.labels[props.lang].title} className={cn('block size-full', className)}>
      <foreignObject x="0" y="0" width="1000" height="700">
        <CertificateArt {...props} />
      </foreignObject>
    </svg>
  );
}

// Thumbnail scale steps by card width (container queries; no inline styles under the CSP).
const fitScale = 'scale-15 @[170px]:scale-17 @[200px]:scale-20 @[230px]:scale-23 @[260px]:scale-26 @[300px]:scale-30';

/** Radio cards, three a row: each design drawn small with sample details (native radios: Base UI's inline styles break the CSP). Turning the certificate off is the summary's switch. */
export function CertificatePicker({ t, name, value, disabled, onChange, art }: { t: Dictionary['courses']['certificate']; name: string; value: CertificateTemplate; disabled?: boolean; onChange: (v: CertificateTemplate) => void; art: Omit<Parameters<typeof CertificateArt>[0], 'design'> }) {
  return (
    <fieldset className="grid grid-cols-2 gap-2 sm:grid-cols-3" disabled={disabled}>
      <legend className="sr-only">{t.label}</legend>
      {CERT_DESIGNS.map((k) => (
        <label key={k} className="flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border border-line p-2 text-[12.5px] has-checked:border-brand has-checked:ring-2 has-checked:ring-brand/30 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
          <input type="radio" name={name} value={k} checked={value === k} onChange={() => onChange(k)} className="sr-only" />
          <span aria-hidden="true" className="@container relative block aspect-[10/7] w-full overflow-hidden rounded-lg border border-line">
            <span className={cn(anchor, fitScale)}>
              <CertificateArt design={k} {...art} />
            </span>
          </span>
          <span className="font-medium">{t.templates[k]}</span>
          <span className="text-[11.5px] leading-snug text-subtle">{t.desc[k]}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** The art at a fixed 250×175 (scale 0.25). */
export function CertThumb(props: Parameters<typeof CertificateArt>[0]) {
  return (
    <span aria-hidden="true" className="relative block h-[175px] w-[250px] flex-none overflow-hidden rounded-lg border border-line">
      <span className={cn(anchor, 'scale-25')}>
        <CertificateArt {...props} />
      </span>
    </span>
  );
}

/** The sample a teacher sees before anyone has finished. */
export const sampleCert = (t: Dictionary['courses']['certificate'], course: string, teacher: string, lessons: number): CertData => ({ learner: t.sampleLearner, course, teacher, lessons, number: 'SAMPLE01', date: new Date() });
