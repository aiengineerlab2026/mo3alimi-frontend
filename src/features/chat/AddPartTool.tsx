'use client';

import { Film, Loader2, Sparkles, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { ChatMessage } from '@/components/chat-message';
import { NativeSwitch } from '@/components/native-switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { MicButton } from '@/features/courses/Dictation';
import { PART_TYPES, QUESTION_TYPES, VIDEO_ACCEPT, type PartType } from '@/features/courses/types';
import type { useLessonPartsOffer } from '@/features/shell/lesson-parts-offer';

type Offer = NonNullable<ReturnType<typeof useLessonPartsOffer>>;

/** "Add part" in the lesson chat: the teacher describes the part; the AI writes it where they choose, optionally on a page of the lesson material, with a video. */
export function AddPartTool({ offer, cancelLabel, onClose }: { offer: Offer; cancelLabel: string; onClose: () => void }) {
  const a = offer.coursesT.aiPart;
  const [v, setV] = useState({ description: '', type: 'concept' as PartType, after: offer.parts.length - 1, material: '', unit: 1, attachmentRequired: false });
  const [video, setVideo] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef<HTMLInputElement>(null);
  const doc = offer.materials.find((m) => m.documentId === v.material);
  const mic = { dictate: offer.coursesT.dictate, stop: offer.coursesT.stopDictation, denied: offer.coursesT.micDenied, error: offer.coursesT.micError };
  const submit = async () => {
    if (!offer.writePart || v.description.trim().length < 5) return;
    setBusy(true);
    try {
      await offer.writePart({
        description: v.description.trim().slice(0, 2000),
        type: v.type,
        after: v.after,
        visual: doc ? { documentId: doc.documentId, unit: Math.min(doc.to, Math.max(doc.from, v.unit)) } : null,
        attachmentRequired: QUESTION_TYPES.has(v.type) && v.attachmentRequired,
        video,
      });
      onClose();
    } catch {
      /* the workspace shows the error */
    } finally {
      setBusy(false);
    }
  };
  const off = busy || offer.busy;
  return (
    <ChatMessage from="assistant" name={a.title} className="flex flex-col gap-2">
      <form
        className="flex flex-col gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="flex flex-col gap-1">
          <Label htmlFor="add-part-desc">{a.description}</Label>
          <div className="relative">
            <Textarea id="add-part-desc" rows={3} maxLength={2000} value={v.description} disabled={off} placeholder={a.descriptionPh} onChange={(e) => setV({ ...v, description: e.target.value })} className="min-h-20 rounded-xl pe-11" />
            <MicButton labels={mic} disabled={off} onText={(x) => setV((c) => ({ ...c, description: c.description ? `${c.description} ${x}` : x }))} className="absolute end-2 bottom-2 size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label htmlFor="add-part-type">{a.type}</Label>
            <NativeSelect id="add-part-type" value={v.type} disabled={off} onChange={(e) => setV({ ...v, type: e.target.value as PartType })} className="w-full">
              {PART_TYPES.map((type) => (
                <NativeSelectOption key={type} value={type}>
                  {offer.coursesT.partType[type]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="add-part-after">{a.position}</Label>
            <NativeSelect id="add-part-after" value={String(v.after)} disabled={off} onChange={(e) => setV({ ...v, after: Number(e.target.value) })} className="w-full">
              {offer.parts.map((p, i) => (
                <NativeSelectOption key={p.key} value={String(i)}>
                  {a.afterPart.replace('{n}', String(i + 1)).replace('{title}', p.title)}
                </NativeSelectOption>
              ))}
              <NativeSelectOption value="-1">{a.atStart}</NativeSelectOption>
            </NativeSelect>
          </div>
        </div>
        {offer.materials.length ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex min-w-40 flex-1 flex-col gap-1">
              <Label htmlFor="add-part-material">{a.material}</Label>
              <NativeSelect id="add-part-material" value={v.material} disabled={off} onChange={(e) => setV({ ...v, material: e.target.value, unit: offer.materials.find((m) => m.documentId === e.target.value)?.from ?? 1 })} className="w-full">
                <NativeSelectOption value="">{a.noMaterial}</NativeSelectOption>
                {offer.materials.map((m) => (
                  <NativeSelectOption key={m.documentId} value={m.documentId}>
                    {m.fileName}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            {doc && doc.to > doc.from ? (
              <div className="flex w-24 flex-col gap-1">
                <Label htmlFor="add-part-unit">{a.page}</Label>
                <Input id="add-part-unit" type="number" min={doc.from} max={doc.to} value={v.unit} disabled={off} onChange={(e) => setV({ ...v, unit: Number.parseInt(e.target.value, 10) || doc.from })} className="rounded-xl" />
              </div>
            ) : null}
          </div>
        ) : null}
        {QUESTION_TYPES.has(v.type) ? (
          <Label className="flex cursor-pointer items-center gap-2.5 text-sm font-normal">
            <NativeSwitch checked={v.attachmentRequired} disabled={off} onChange={(e) => setV({ ...v, attachmentRequired: e.target.checked })} />
            {offer.coursesT.partEdit.attachment}
          </Label>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Input ref={videoRef} type="file" accept={VIDEO_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => setVideo(e.target.files?.[0] ?? null)} />
          <Button type="button" variant="outline" size="sm" disabled={off} onClick={() => videoRef.current?.click()} className="rounded-xl">
            <Film aria-hidden="true" />
            {video ? video.name : a.video}
          </Button>
          {video ? (
            <Button type="button" variant="ghost" size="icon-sm" disabled={off} aria-label={a.removeVideo} title={a.removeVideo} onClick={() => setVideo(null)} className="rounded-lg">
              <X aria-hidden="true" />
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={off || !offer.writePart || v.description.trim().length < 5} className="rounded-xl">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
            {busy ? a.writing : a.submit}
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={onClose} className="rounded-xl">
            <X aria-hidden="true" />
            {cancelLabel}
          </Button>
        </div>
      </form>
    </ChatMessage>
  );
}
