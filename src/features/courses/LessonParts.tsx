'use client';

import { Bold, Check, ChevronDown, ChevronRight, Eye, FileImage, GraduationCap, ImageOff, Italic, List, ListOrdered, Loader2, PenLine, Play, Plus, RefreshCw, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NativeSwitch } from '@/components/native-switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { openPart, SELECT_PART_EVENT, useLessonPartsOffer } from '@/features/shell/lesson-parts-offer';
import { cn } from '@/lib/utils';
import { AddToNotesButton } from './LessonNotes';
import { clipLessonNote, partClip } from './lesson-notes';
import { Markdown } from './Markdown';
import { isImageKind, QUESTION_TYPES, type DiagramFocus } from './types';

const FORMATS = [
  { key: 'bold', icon: Bold, wrap: '**' },
  { key: 'italic', icon: Italic, wrap: '_' },
  { key: 'bullets', icon: List, wrap: '- ' },
  { key: 'numbered', icon: ListOrdered, wrap: '1. ' },
] as const;

/**
 * Lesson parts as "Compact rows": every part a short row with a checkbox; only the one being edited opens in place.
 * Ticking parts brings up a dark bar for bulk actions.
 */
export function LessonParts({ cancelLabel }: { cancelLabel: string }) {
  const offer = useLessonPartsOffer();
  return offer?.parts.length ? <PartsSwitcher offer={offer} cancelLabel={cancelLabel} /> : null;
}

function PartsSwitcher({ offer, cancelLabel }: { offer: NonNullable<ReturnType<typeof useLessonPartsOffer>>; cancelLabel: string }) {
  const pe = offer.coursesT.partEdit;
  const [sel, setSel] = useState(0);
  // -1 = every part collapsed.
  const current = sel < 0 ? -1 : Math.min(sel, offer.parts.length - 1);
  // Set by the editor: switching parts with unsaved edits asks first.
  const dirty = useRef(false);
  // Parts ticked for bulk delete, by key; keys of removed parts simply stop matching.
  const [picked, setPicked] = useState<readonly string[]>([]);
  const chosen = offer.parts.flatMap((p, i) => (picked.includes(p.key) ? [i] : []));
  const allPicked = chosen.length === offer.parts.length;
  const removeParts = async (indexes: number[]) => {
    await offer.remove(indexes);
    setPicked([]);
  };
  const select = (i: number) => {
    // Its own header collapses the open part, like an accordion.
    if (i !== current && !offer.parts[i]) return;
    if (dirty.current && !confirm(pe.discardChanges)) return;
    dirty.current = false;
    if (i === current) return setSel(-1);
    setSel(i);
    offer.showPart?.(i);
  };
  useEffect(() => {
    openPart.index = current;
    return () => {
      openPart.index = -1;
    };
  }, [current]);
  // The opened part's header scrolls to the top of the panel (not on first load).
  const openKey = offer.parts[current]?.key;
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (openKey) document.getElementById(`part-${openKey}-row`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [openKey]);
  // A part just added (by hand or by the AI) opens here.
  useEffect(() => {
    const open = (e: Event) => setSel((e as CustomEvent<number>).detail);
    window.addEventListener(SELECT_PART_EVENT, open);
    return () => window.removeEventListener(SELECT_PART_EVENT, open);
  }, []);
  return (
    <div className="relative mb-4 flex flex-col gap-2.5" aria-busy={offer.regenerating ? true : undefined}>
      {offer.regenerating ? (
        <div role="status" className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 rounded-2xl bg-[#FBF8F2]/80 backdrop-blur-[2px] dark:bg-panel/80">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-white text-brand shadow-card dark:bg-panel">
            <Loader2 className="size-6 animate-spin" aria-hidden="true" />
          </span>
          <p className="text-sm font-semibold text-ink">{offer.regenerating}</p>
        </div>
      ) : null}
      {offer.unusedVisuals.length ? (
        <p role="note" className="flex gap-2 rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-[13px] leading-relaxed text-[#7A4E06]">
          <ImageOff className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {offer.labels.unusedVisuals.replace('{names}', offer.unusedVisuals.join('، '))}
        </p>
      ) : null}
      {offer.acceptDraft ? (
        <p className="flex items-center gap-2 text-[12.5px] leading-relaxed text-ink-muted">
          <Sparkles className="size-4 flex-none text-[#7A4E06]" aria-hidden="true" />
          {offer.labels.draftIntro.replace('{n}', String(offer.parts.length))}
        </p>
      ) : null}
      {/* Compact rows: Select all, then whole-lesson actions. */}
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <Label className="flex items-center gap-2 font-normal">
          <input type="checkbox" className="size-[18px] accent-brand" checked={allPicked} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !allPicked; }} onChange={(e) => setPicked(e.target.checked ? offer.parts.map((p) => p.key) : [])} disabled={offer.busy} />
          {offer.labels.selectAll}
        </Label>
        <span className="flex-1" />
        {offer.regenerate ? (
          <Button type="button" variant="outline" disabled={offer.busy} onClick={() => void offer.regenerate?.()} className="h-8 rounded-[10px] border-[#DFE4EC] px-3 text-[13px] dark:border-line">
            <RefreshCw aria-hidden="true" />
            {pe.regenerateAll}
          </Button>
        ) : null}
        {offer.previewPart ? (
          <Button type="button" disabled={offer.busy} onClick={() => offer.previewPart?.()} className="h-8 gap-[7px] rounded-[10px] bg-linear-to-r from-[#10296E] to-[#2456D6] ps-1.5 pe-3 text-[13px] font-semibold text-white hover:opacity-95">
            <span className="flex size-5 items-center justify-center rounded-full bg-white/20">
              <Play className="size-3 fill-current rtl:-scale-x-100" aria-hidden="true" />
            </span>
            {pe.previewLesson}
          </Button>
        ) : null}
      </div>
      {/* Every part is a short row; only the one being edited opens in place. */}
      <ol className="flex flex-col gap-1.5">
        {offer.parts.map((p, i) => {
          const open = i === current;
          return (
            <li key={p.key} id={`part-${p.key}-row`} className={cn('scroll-mt-2 rounded-xl border border-s-4 border-[#EFE6D4] bg-white dark:border-line dark:bg-panel', TONES[p.tone].edge)}>
              <div className="flex items-center gap-2.5 px-3 py-2">
                <input type="checkbox" className="size-[18px] flex-none accent-brand" checked={picked.includes(p.key)} onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, p.key] : cur.filter((k) => k !== p.key)))} disabled={offer.busy} aria-label={offer.labels.selectPart.replace('{n}', String(i + 1))} />
                <button type="button" onClick={() => select(i)} aria-expanded={open} aria-controls={`part-${p.key}-panel`} aria-label={open ? undefined : `${pe.jumpTo}: ${i + 1}. ${p.title}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-start focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                  <b className="w-[18px] flex-none text-[12.5px] tabular-nums">{i + 1}</b>
                  <span className={cn('min-w-0 flex-1 truncate', open ? 'text-[15px] font-semibold' : 'text-[13.5px] font-medium')} dir="auto">
                    {p.title}
                  </span>
                  <span className={cn('inline-flex h-[22px] flex-none items-center rounded-md px-2 text-[11.5px] font-medium whitespace-nowrap', TONES[p.tone].chip)}>{p.typeLabel}</span>
                  <ChevronDown className={cn('size-4 flex-none text-ink-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
                </button>
              </div>
              {open ? (
                <div id={`part-${p.key}-panel`} className="border-t border-[#EFE6D4] dark:border-line">
                  <PartEditor key={`${p.key}|${p.title}|${p.content}|${p.question ?? ''}`} offer={offer} p={p} i={i} cancelLabel={cancelLabel} dirtyRef={dirty} onDelete={() => void removeParts([i])} onNext={i < offer.parts.length - 1 ? () => select(i + 1) : undefined} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {offer.add ? (
        <Button variant="outline" type="button" disabled={offer.busy} onClick={() => void offer.add?.()} className="h-10 justify-center rounded-xl border-dashed border-[#DCCFB6] bg-transparent text-[13px] text-brand dark:border-line">
          <Plus aria-hidden="true" />
          {offer.labels.addPart}
        </Button>
      ) : null}
      {/* Ticking parts brings up the dark bar with what can be done to all of them. */}
      {chosen.length ? (
        <div role="toolbar" aria-label={offer.labels.deleteSelected.replace('{n}', String(chosen.length))} className="sticky bottom-2 z-20 flex items-center gap-2.5 rounded-xl bg-[#141A26] px-3.5 py-2 text-[12.5px] text-white shadow-card">
          <b>{pe.selectedN.replace('{n}', String(chosen.length))}</b>
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" onClick={() => setPicked([])} className="h-8 text-white hover:bg-white/10 hover:text-white">
            <X aria-hidden="true" />
            {cancelLabel}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={offer.busy} onClick={() => void removeParts(chosen)} className="h-8 text-[#FFB4A8] hover:bg-white/10 hover:text-[#FFB4A8]">
            <Trash2 aria-hidden="true" />
            {offer.labels.delete}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

type OfferPart = NonNullable<ReturnType<typeof useLessonPartsOffer>>['parts'][number];

/** The picked part, always editable. Question parts hold only their type and a brief: the tutor writes a fresh question from it each time. */
function PartEditor({ offer, p, i, cancelLabel, dirtyRef, onDelete, onNext }: { offer: NonNullable<ReturnType<typeof useLessonPartsOffer>>; p: OfferPart; i: number; cancelLabel: string; dirtyRef: React.RefObject<boolean>; onDelete: () => void; onNext?: () => void }) {
  const pe = offer.coursesT.partEdit;
  const isQuestion = p.tone !== 'content';
  const init = () => ({ type: p.type, title: p.title, content: p.content, question: p.question ?? '', attachmentRequired: p.attachmentRequired, diagramId: p.diagramFocus?.diagramId ?? '', nodes: p.diagramFocus?.nodes ?? [] });
  const [draft, setDraft] = useState(init);
  const changed = JSON.stringify(draft) !== JSON.stringify(init());
  useEffect(() => {
    dirtyRef.current = changed;
  }, [changed, dirtyRef]);
  const [contentMode, setContentMode] = useState<'write' | 'preview'>('write');
  const contentRef = useRef<HTMLTextAreaElement>(null);
  /** Wraps the selection in Markdown, or prefixes its lines for lists. */
  const format = (wrap: string) => {
    const el = contentRef.current;
    if (!el) return;
    const { selectionStart: from, selectionEnd: to, value } = el;
    const sel = value.slice(from, to);
    const next = wrap.endsWith(' ') ? sel.split('\n').map((l, n) => (wrap === '1. ' ? `${n + 1}. ` : wrap) + l).join('\n') : `${wrap}${sel}${wrap}`;
    setDraft((d) => ({ ...d, content: (value.slice(0, from) + next + value.slice(to)).slice(0, 6000) }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from, from + next.length);
    });
  };
  const save = async () => {
    const diagram = offer.diagrams.find((d) => d.id === draft.diagramId);
    const diagramFocus: DiagramFocus | null = diagram
      ? { diagramId: diagram.id, nodes: draft.nodes.filter((id) => diagram.nodes.some((n) => n.id === id)), edges: p.diagramFocus?.edges ?? [], cues: p.diagramFocus?.cues ?? [] }
      : null;
    await offer.save(i, {
      type: draft.type,
      title: draft.title.trim().slice(0, 200),
      content: draft.content.slice(0, 6000),
      question: isQuestion ? draft.question.trim().slice(0, 2000) : null,
      attachmentRequired: isQuestion && draft.attachmentRequired,
      diagramFocus,
      // Parts with both a chart and an image show both (chart first); there is no pick any more.
      material: null,
    });
  };
  const field = 'rounded-[11px] border border-[#E3DCCD] bg-white text-[13px] dark:border-line dark:bg-field';
  const caption = 'text-[11px] font-semibold tracking-[.08em] text-ink-muted uppercase';
  const diagram = offer.diagrams.find((d) => d.id === draft.diagramId);
  return (
    <form
      className="flex min-w-0 flex-col gap-2.5 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="flex items-center gap-2">
        <span className="flex-1" />
        <Button variant="ghost" type="button" disabled={offer.busy || !offer.previewPart} title={offer.labels.preview} onClick={() => offer.previewPart?.(i)} className="h-[30px] gap-[5px] rounded-[9px] bg-[#E7EEFC] px-2.5 text-[12.5px] font-medium text-[#1A45AA] hover:bg-[#DCE6FB] dark:bg-brand/20 dark:text-brand">
          <GraduationCap aria-hidden="true" />
          {pe.preview}
        </Button>
        {offer.regeneratePart ? (
          <Button variant="ghost" type="button" size="icon-sm" disabled={offer.busy} aria-label={pe.regeneratePart} title={pe.regeneratePart} onClick={() => void offer.regeneratePart?.(i)} className="size-[30px] rounded-lg text-ink-muted">
            {offer.busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
          </Button>
        ) : null}
        <AddToNotesButton t={offer.coursesT.notes} onClick={() => clipLessonNote(partClip({ title: p.title, content: p.content, question: p.question, options: p.options }), offer.coursesT.notes.added)} className="size-[30px] rounded-lg text-ink-muted" />
        <Button variant="ghost" type="button" size="icon-sm" disabled={offer.busy} aria-label={offer.labels.delete} title={offer.labels.delete} onClick={onDelete} className="size-[30px] rounded-lg text-danger hover:bg-danger/10">
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-col gap-[5px]">
        <Label htmlFor={`part-${p.key}-title`} className={caption}>
          {offer.labels.title}
        </Label>
        <Input id={`part-${p.key}-title`} dir="auto" value={draft.title} maxLength={200} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} className={cn(field, 'h-10 font-semibold')} />
      </div>
      {offer.diagrams.length ? (
        <fieldset className="flex flex-col gap-2 rounded-[14px] border border-[#DDE5F3] bg-linear-to-b from-[#F6F8FD] to-[#EEF2FA] p-3 dark:border-line dark:from-surface dark:to-surface">
          <legend className="sr-only">{pe.highlight}</legend>
          <div className="flex flex-wrap items-center gap-2">
            <span className={caption} aria-hidden="true">
              {pe.highlight}
            </span>
            <span className="flex-1" />
            {offer.diagrams.length > 1 || !draft.diagramId ? (
              <NativeSelect
                aria-label={offer.coursesT.material.focus}
                value={draft.diagramId}
                onChange={(e) => setDraft((d) => ({ ...d, diagramId: e.target.value, nodes: [] }))}
                className="[&_select]:h-[30px] [&_select]:rounded-lg [&_select]:border-[#E1E6EE] [&_select]:bg-white [&_select]:text-xs dark:[&_select]:border-line dark:[&_select]:bg-field"
              >
                <NativeSelectOption value="">{offer.coursesT.material.none}</NativeSelectOption>
                {offer.diagrams.map((d) => (
                  <NativeSelectOption key={d.id} value={d.id}>
                    {d.title}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            ) : (
              <span className="text-xs font-semibold" dir="auto">
                {diagram?.title}
              </span>
            )}
          </div>
          {diagram ? (
            <div className="flex flex-wrap gap-1.5">
              {diagram.nodes.map((n, ni) => {
                const on = draft.nodes.includes(n.id);
                return (
                  <Button
                    key={n.id}
                    variant="ghost"
                    type="button"
                    aria-pressed={on}
                    onClick={() => setDraft((d) => ({ ...d, nodes: on ? d.nodes.filter((id) => id !== n.id) : [...d.nodes, n.id] }))}
                    className={cn('h-8 max-w-full gap-1.5 rounded-[10px] border px-2.5 ps-1 text-xs font-semibold', on ? 'border-brand bg-brand text-white shadow-[0_6px_14px_-6px_rgba(36,86,214,.7)] hover:bg-brand hover:text-white' : 'border-[#E1E6EE] bg-white text-ink dark:border-line dark:bg-panel')}
                  >
                    <span className={cn('flex size-5 flex-none items-center justify-center rounded-full text-[11px] tabular-nums', on ? 'bg-white/20' : 'bg-[#F3F5F9] dark:bg-surface')}>{ni + 1}</span>
                    <span className="truncate" dir="auto">
                      {n.label}
                    </span>
                  </Button>
                );
              })}
              <Button variant="ghost" type="button" aria-pressed={!draft.nodes.length} onClick={() => setDraft((d) => ({ ...d, nodes: [] }))} className="h-8 gap-1 rounded-[10px] border border-dashed border-[#C9D2E3] px-2.5 text-xs text-ink-muted dark:border-line">
                <X aria-hidden="true" />
                {pe.none}
              </Button>
            </div>
          ) : null}
        </fieldset>
      ) : null}
      <div className="flex flex-col gap-[5px]">
        <Label htmlFor={`part-${p.key}-content`} className={caption}>
          {pe.contentLabel}
        </Label>
        <div className="overflow-hidden rounded-[11px] border border-[#E3DCCD] bg-white focus-within:border-brand dark:border-line dark:bg-field">
          <div className="flex items-center gap-0.5 border-b border-[#F1ECE2] px-2 py-[5px] dark:border-line">
            {FORMATS.map(({ key, icon: FIcon, wrap }) => (
              <Button key={key} variant="ghost" type="button" size="icon-sm" disabled={contentMode === 'preview'} aria-label={pe[key]} title={pe[key]} onClick={() => format(wrap)} className="size-[26px] rounded-[7px] text-ink-muted">
                <FIcon aria-hidden="true" />
              </Button>
            ))}
            <span className="flex-1" />
            <span role="group" className="flex rounded-lg bg-[#F3F5F9] p-0.5 dark:bg-surface">
              {(['write', 'preview'] as const).map((m) => (
                <Button
                  key={m}
                  variant="ghost"
                  type="button"
                  aria-pressed={contentMode === m}
                  onClick={() => {
                    setContentMode(m);
                    // The material panel follows the part being previewed.
                    if (m === 'preview') offer.showPart?.(i);
                  }}
                  className={cn('h-6 gap-1 rounded-md px-2 text-[11.5px] text-ink-muted [&_svg]:size-3.5', contentMode === m && 'bg-white font-semibold text-ink shadow-xs dark:bg-panel')}
                >
                  {m === 'write' ? <PenLine aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  {pe[m]}
                </Button>
              ))}
            </span>
          </div>
          {contentMode === 'write' ? (
            <Textarea ref={contentRef} id={`part-${p.key}-content`} dir="auto" rows={5} value={draft.content} maxLength={6000} onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))} className="min-h-24 rounded-none border-0 text-[13px] leading-relaxed shadow-none focus-visible:ring-0" />
          ) : (
            <div id={`part-${p.key}-content`} className="flex min-h-24 flex-col gap-3 px-3 py-2">
              {draft.content.trim() ? <Markdown>{draft.content}</Markdown> : <p className="text-sm text-subtle">{pe.emptyPreview}</p>}
              {offer.renderMaterial && (offer.diagrams.length || p.visuals.length) ? <div className="flex h-[420px] min-h-0 flex-col">{offer.renderMaterial()}</div> : null}
            </div>
          )}
        </div>
      </div>
      {isQuestion ? (
        <div className="flex flex-col gap-[5px]">
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor={`part-${p.key}-question`} className={caption}>
              {pe.questionBrief}
              <span className="font-normal tracking-normal normal-case">· {pe.questionBriefHint}</span>
            </Label>
            <span className="flex-1" />
            <NativeSelect
              aria-label={pe.questionType}
              value={draft.type}
              onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value }))}
              className="[&_select]:h-[30px] [&_select]:rounded-lg [&_select]:border-[#E1E6EE] [&_select]:bg-white [&_select]:text-xs dark:[&_select]:border-line dark:[&_select]:bg-field"
            >
              {[...QUESTION_TYPES].map((type) => (
                <NativeSelectOption key={type} value={type}>
                  {offer.coursesT.partType[type]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Textarea id={`part-${p.key}-question`} dir="auto" rows={2} value={draft.question} maxLength={2000} placeholder={pe.questionBriefPh} onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))} className={cn(field, 'min-h-[60px] leading-normal')} />
        </div>
      ) : null}
      {p.visuals.length ? (
        <div className="flex flex-col gap-[5px]">
          <span className={caption}>{pe.fromMaterial}</span>
          {p.visuals.map((v) => (
            <p key={`${v.documentId}:${v.unit}`} className="flex flex-col gap-0.5 rounded-[10px] bg-[#F6F3EC] px-2.5 py-2 text-xs dark:bg-surface">
              <span className="flex min-w-0 items-center gap-2">
                <FileImage className="size-3.5 flex-none" aria-hidden="true" />
                <b className="truncate font-semibold" dir="auto">
                  {v.fileName}
                </b>
                {isImageKind(v.kind) ? null : (
                  <span className="flex-none text-ink-muted">
                    · {offer.labels.unitNames[v.kind]} {v.unit}
                  </span>
                )}
              </span>
              {v.caption ? (
                <span className="block text-ink-muted break-words" dir="auto">
                  {v.caption}
                </span>
              ) : null}
            </p>
          ))}
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {isQuestion ? (
          <Label className="font-normal leading-[inherit] select-auto flex min-w-48 flex-1 cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFE6D4] bg-white px-3 py-2.5 text-[12.5px] dark:border-line dark:bg-panel">
            <NativeSwitch checked={draft.attachmentRequired} onChange={(e) => setDraft((d) => ({ ...d, attachmentRequired: e.target.checked }))} />
            {pe.attachment}
          </Label>
        ) : null}
        <div className="min-w-48 flex-1">{offer.renderVideo?.(i)}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-[#F1ECE2] pt-2.5 dark:border-line">
        <Button type="button" variant="ghost" disabled={!changed} onClick={() => setDraft(init())} className="h-[34px] rounded-[10px] px-2.5 text-ink-muted">
          <X aria-hidden="true" />
          {cancelLabel}
        </Button>
        <span className="flex-1" />
        <Button type="submit" variant="outline" disabled={offer.busy || !changed || !draft.title.trim() || !draft.content.trim()} className="h-[34px] rounded-[10px]">
          <Check aria-hidden="true" />
          {pe.savePart}
        </Button>
        {onNext ? (
          <Button type="button" onClick={onNext} className="h-[34px] rounded-[10px]">
            {pe.nextPart}
            <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
        ) : null}
      </div>
    </form>
  );
}

/** Part colours: questions saffron, multiple choice violet, teaching content the accent blue. */
const TONES = {
  question: { edge: 'border-s-amber', chip: 'bg-amber-soft text-[#7A4E06]' },
  choice: { edge: 'border-s-[#7C5CD6]', chip: 'bg-violet-soft text-violet' },
  content: { edge: 'border-s-brand', chip: 'bg-[#E7EEFC] text-brand-strong' },
} as const;

