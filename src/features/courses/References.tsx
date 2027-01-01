'use client';

import { AlertTriangle, CheckCircle2, FileText, ImageIcon, Loader2, Presentation, Sparkles, Trash2, Upload, XCircle } from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, bffUpload, ClientApiError } from './client-api';
import { errText } from './CourseForms';
import { documentListSchema, documentSchema, isImageKind, REF_ACCEPT, refFileProblem, type CourseDocument, type LessonRef, type SourceMode } from './types';
import { Label } from '@/components/ui/label';

type T = Dictionary['courses'];
const fileSize = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** Course documents with live status: polls while any file is still being read. */
export function useCourseDocuments(courseId: string) {
  const [docs, setDocs] = useState<CourseDocument[] | null>(null);
  const [uploads, setUploads] = useState<{ key: string; name: string; error: string | null }[]>([]);
  const load = useCallback(async () => {
    setDocs((await bff(`/courses/${courseId}/documents`, documentListSchema)).items);
  }, [courseId]);

  useEffect(() => {
    void load();
  }, [load]);
  const processing = docs?.some((d) => d.status === 'processing') ?? false;
  useEffect(() => {
    if (!processing) return;
    const id = setInterval(() => void load(), 2000);
    return () => clearInterval(id);
  }, [processing, load]);

  /** Uploads files one by one; resolves with the documents that were accepted. */
  async function upload(files: File[], t: T) {
    const accepted: CourseDocument[] = [];
    for (const file of files) {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      const problem = refFileProblem(file);
      const local = problem ? `${file.name} ${t.refs[problem]}` : null;
      setUploads((u) => [...u.filter((x) => x.key !== key), { key, name: file.name, error: local }]);
      if (local) continue;
      try {
        accepted.push(await bffUpload(`/courses/${courseId}/documents`, documentSchema, file));
        setUploads((u) => u.filter((x) => x.key !== key));
      } catch (err) {
        setUploads((u) => u.map((x) => (x.key === key ? { ...x, error: `${file.name}: ${errText(t, err)}` } : x)));
      }
    }
    await load();
    return accepted;
  }

  async function remove(id: string) {
    await bff(`/documents/${id}`, z.unknown(), { method: 'DELETE' });
    await load();
  }

  const busy = processing || uploads.some((u) => !u.error);
  return { docs, uploads, busy, upload, remove, dismiss: (key: string) => setUploads((u) => u.filter((x) => x.key !== key)) };
}

interface Selection {
  value: LessonRef[];
  onChange: (refs: LessonRef[]) => void;
  mode: SourceMode;
  onModeChange: (mode: SourceMode) => void;
}

/**
 * Upload + list of course reference files. With `selection`, each ready file can be used in the
 * lesson with a page/slide/lesson range; without it, this manages the course's files.
 */
export function ReferencesPanel({ t, selection, files }: { t: T; selection?: Selection; files: ReturnType<typeof useCourseDocuments> }) {
  const { docs, uploads, upload, remove, dismiss } = files;
  const [dragging, setDragging] = useState(false);
  const inputId = useId();
  const selected = (id: string) => selection?.value.find((r) => r.documentId === id);

  // Files uploaded here join the lesson once they are read (whole document by default).
  const autoSelect = useRef(new Set<string>());
  async function add(list: FileList | null) {
    if (!list?.length) return;
    const accepted = await upload([...list], t);
    if (selection) for (const d of accepted) autoSelect.current.add(d.id);
  }
  useEffect(() => {
    if (!selection || !docs) return;
    const done = docs.filter((d) => autoSelect.current.has(d.id) && d.status !== 'processing');
    if (!done.length) return;
    for (const d of done) autoSelect.current.delete(d.id);
    const fresh = done.filter((d) => d.status === 'ready' && !selected(d.id)).map((d) => ({ documentId: d.id, fromUnit: 1, toUnit: d.unitCount, showDuringExplanation: false }));
    if (fresh.length) selection.onChange([...selection.value, ...fresh]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when document statuses change
  }, [docs]);

  const setRange = (id: string, patch: Partial<LessonRef>) => selection?.onChange(selection.value.map((r) => (r.documentId === id ? { ...r, ...patch } : r)));

  return (
    <div className="flex flex-col gap-3">
      <Label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void add(e.dataTransfer.files);
        }}
        className={`font-normal leading-[inherit] text-[length:inherit] select-auto flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${dragging ? 'border-brand bg-brand-soft' : 'border-line bg-field hover:border-brand-line hover:bg-brand-soft/50'}`}
      >
        <Upload className="size-6 text-brand" aria-hidden="true" />
        <span className="text-sm font-medium">
          {t.refs.drop} <span className="text-brand underline">{t.refs.browse}</span>
        </span>
        <span className="text-xs text-subtle">{t.refs.types}</span>
        <Input
          id={inputId}
          type="file"
          multiple
          accept={REF_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = '';
          }}
        />
      </Label>

      {uploads.length ? (
        <ul className="flex flex-col gap-1.5" aria-live="polite">
          {uploads.map((u) => (
            <li key={u.key} className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${u.error ? 'bg-danger-soft text-danger' : 'bg-field'}`}>
              {u.error ? <XCircle className="size-4 flex-none" aria-hidden="true" /> : <Loader2 className="size-4 flex-none animate-spin text-brand" aria-hidden="true" />}
              <span className="min-w-0 flex-1 truncate">{u.error ?? `${t.refs.uploading} · ${u.name}`}</span>
              {u.error ? (
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => dismiss(u.key)} aria-label={t.cancelDictation}>
                  <XCircle aria-hidden="true" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {docs === null ? (
        <Loader2 className="size-5 animate-spin self-center text-subtle" aria-hidden="true" />
      ) : docs.length === 0 ? (
        <p className="text-sm text-subtle">{t.refs.empty}</p>
      ) : (
        // The teacher's references first; illustrations AI drew for lesson parts apart, under their own heading.
        <div className="flex flex-col gap-4">
          {([false, true] as const).map((ai) => {
            const list = docs.filter((d) => d.aiGenerated === ai);
            return list.length ? (
        <section key={String(ai)} className="flex flex-col gap-2" aria-label={ai ? t.refs.aiImages : t.refs.yourFiles}>
          {ai ? (
            <div className="flex flex-col gap-0.5 pt-1">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Sparkles className="size-4 text-brand" aria-hidden="true" />
                {t.refs.aiImages}
              </h3>
              <p className="text-xs text-subtle">{t.refs.aiImagesHint}</p>
            </div>
          ) : null}
        <ul className="flex flex-col gap-2">
          {list.map((d) => {
            const ref = selected(d.id);
            return (
              <li key={d.id} className={`flex flex-col gap-2 rounded-xl border p-3 ${ref ? 'border-brand-line bg-brand-soft/40' : 'border-line bg-white'}`}>
                <div className="flex items-center gap-2.5">
                  {selection ? (
                    <input
                      type="checkbox"
                      className="size-4 flex-none accent-[var(--color-brand)]"
                      checked={!!ref}
                      disabled={d.status !== 'ready' && !ref}
                      onChange={(e) =>
                        selection.onChange(e.target.checked ? [...selection.value, { documentId: d.id, fromUnit: 1, toUnit: Math.max(1, d.unitCount), showDuringExplanation: false }] : selection.value.filter((r) => r.documentId !== d.id))
                      }
                      aria-label={`${t.refs.use}: ${d.fileName}`}
                    />
                  ) : null}
                  {isImageKind(d.kind) && d.status === 'ready' ? (
                    // Same-origin through the BFF; the backend serves only verified PNG/JPEG/WebP to the owner.
                    // eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image
                    <img src={d.url ?? `/api/v1/documents/${d.id}/units/1/image`} alt="" className="size-10 flex-none rounded-md border border-line object-cover" />
                  ) : isImageKind(d.kind) ? (
                    <ImageIcon className="size-5 flex-none text-subtle" aria-hidden="true" />
                  ) : d.kind === 'pptx' ? (
                    <Presentation className="size-5 flex-none text-subtle" aria-hidden="true" />
                  ) : (
                    <FileText className="size-5 flex-none text-subtle" aria-hidden="true" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium" dir="auto">
                      {d.fileName}
                    </p>
                    <p className="text-xs text-subtle">
                      {d.kind.toUpperCase()} · {fileSize(d.sizeBytes)}
                      {d.status === 'ready' ? ` · ${d.unitCount} ${t.refs.units[d.kind]}` : ''}
                    </p>
                  </div>
                  {d.flagged ? (
                    <span title={t.refs.flagged} className="text-alert">
                      <AlertTriangle className="size-4" aria-label={t.refs.flagged} />
                    </span>
                  ) : null}
                  <StatusBadge t={t} doc={d} />
                  {!selection || d.status === 'failed' ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        if (confirm(t.refs.confirmRemove)) void remove(d.id);
                      }}
                      aria-label={`${t.refs.remove}: ${d.fileName}`}
                      title={t.refs.remove}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
                {d.status === 'failed' && d.errorCode ? <p className="text-xs text-danger">{errText(t, new ClientApiError(422, d.errorCode))}</p> : null}
                {ref && d.status === 'ready' && d.unitCount > 1 ? <RangePicker t={t} doc={d} value={ref} onChange={(patch) => setRange(d.id, patch)} /> : null}
                {ref && d.status === 'ready' ? (
                  <Label className="font-normal leading-[inherit] select-auto flex items-start gap-2 ps-7 text-sm">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 flex-none accent-[var(--color-brand)]"
                      checked={ref.showDuringExplanation}
                      onChange={(e) => setRange(d.id, { showDuringExplanation: e.target.checked })}
                    />
                    <span>
                      <span className="block">{t.refs.showDuring}</span>
                      <span className="text-xs text-subtle">{t.refs.showDuringHint}</span>
                    </span>
                  </Label>
                ) : null}
              </li>
            );
          })}
        </ul>
        </section>
            ) : null;
          })}
        </div>
      )}

      {selection ? (
        selection.value.length ? (
          <fieldset className="flex flex-col gap-2 pt-1">
            <legend className="mb-1 text-sm font-medium">{t.refs.modeTitle}</legend>
            {(['references_and_general', 'references_only'] as const).map((m) => (
              <Label key={m} className={`font-normal leading-[inherit] select-auto flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-sm ${selection.mode === m ? 'border-brand-line bg-brand-soft/40' : 'border-line'}`}>
                <input type="radio" name={`${inputId}-mode`} className="mt-0.5 accent-[var(--color-brand)]" checked={selection.mode === m} onChange={() => selection.onModeChange(m)} />
                <span>
                  <span className="block font-medium">{m === 'references_only' ? t.refs.modeOnly : t.refs.modeMix}</span>
                  <span className="text-xs text-subtle">{m === 'references_only' ? t.refs.modeOnlyHint : t.refs.modeMixHint}</span>
                </span>
              </Label>
            ))}
          </fieldset>
        ) : (
          <p className="text-xs text-subtle">{t.refs.none}</p>
        )
      ) : null}
    </div>
  );
}

function StatusBadge({ t, doc }: { t: T; doc: CourseDocument }) {
  if (doc.status === 'processing')
    return (
      <Badge className="bg-brand-soft text-brand">
        <Loader2 className="animate-spin" aria-hidden="true" />
        {t.refs.processing}
      </Badge>
    );
  if (doc.status === 'failed')
    return (
      <Badge className="bg-danger-soft text-danger">
        <XCircle aria-hidden="true" />
        {t.refs.failed}
      </Badge>
    );
  return (
    <Badge className="bg-success-soft text-success">
      <CheckCircle2 aria-hidden="true" />
      {t.refs.ready}
    </Badge>
  );
}

/** Pages/slides use numbers; DOCX/TXT lessons are picked by their headings. */
function RangePicker({ t, doc, value, onChange }: { t: T; doc: CourseDocument; value: LessonRef; onChange: (patch: Partial<LessonRef>) => void }) {
  const n = doc.unitCount;
  const clamp = (v: number) => Math.min(n, Math.max(1, Math.round(v) || 1));
  const labels = doc.unitLabels;
  const control = (key: 'fromUnit' | 'toUnit', label: string) =>
    labels ? (
      <NativeSelect aria-label={`${label} (${t.refs.unit[doc.kind]})`} className="max-w-56" value={value[key]} onChange={(e) => onChange(order(key, Number(e.target.value)))}>
        {labels.map((l, i) => (
          <NativeSelectOption key={i} value={i + 1}>
            {i + 1}. {l || t.refs.unit[doc.kind]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    ) : (
      <Input type="number" inputMode="numeric" min={1} max={n} aria-label={`${label} (${t.refs.unit[doc.kind]})`} className="h-9 w-20" value={value[key]} onChange={(e) => onChange(order(key, clamp(Number(e.target.value))))} />
    );
  // Keep from ≤ to: moving one end past the other moves both.
  const order = (key: 'fromUnit' | 'toUnit', v: number): Partial<LessonRef> =>
    key === 'fromUnit' ? { fromUnit: v, ...(v > value.toUnit && { toUnit: v }) } : { toUnit: v, ...(v < value.fromUnit && { fromUnit: v }) };

  return (
    <div className="flex flex-wrap items-center gap-2 ps-7 text-sm">
      <span className="text-subtle">{t.refs.unit[doc.kind]}</span>
      <span>{t.refs.from}</span>
      {control('fromUnit', t.refs.from)}
      <span>{t.refs.to}</span>
      {control('toUnit', t.refs.to)}
      <span className="text-xs text-subtle">
        {t.refs.of} {n}
      </span>
    </div>
  );
}

/** References tab: manage the course's files. */
export function CourseReferences({ t, courseId }: { t: T; courseId: string }) {
  const files = useCourseDocuments(courseId);
  return (
    <section className="flex max-w-2xl flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
      <p className="text-sm text-subtle">{t.refs.manageHint}</p>
      <ReferencesPanel t={t} files={files} />
    </section>
  );
}
