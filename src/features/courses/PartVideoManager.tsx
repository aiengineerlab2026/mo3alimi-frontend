'use client';

import { Captions, Eye, EyeOff, Film, Loader2, RefreshCw, RotateCw, Trash2, Upload, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff, ClientApiError } from './client-api';
import { partVideoSchema, VIDEO_ACCEPT, type PartVideo } from './types';
import { UploadError, uploadChunks, xhrPutChunk } from './video-upload';
import { Label } from '@/components/ui/label';

type T = Dictionary['courses'];
const DEFAULT_CHUNK = 6 * 1024 * 1024;
const iconBtn = 'size-8 rounded-lg text-ink-muted';

/** Teacher controls for one part's video: upload (chunked, resumable), preview, replace, delete, required, captions. */
export function PartVideoManager({ t, lessonId, partKey, video, onChanged }: { t: T; lessonId: string; partKey: string; video: PartVideo | undefined; onChanged: () => Promise<void> }) {
  const v = t.video;
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  // Kept after a failure so Retry resumes from what the server already has.
  const pending = useRef<{ id: string; file: File; chunkBytes: number } | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const vttInput = useRef<HTMLInputElement>(null);
  const reqId = useId();

  const message = (e: unknown) => {
    const status = e instanceof UploadError || e instanceof ClientApiError ? e.status : 0;
    if (status === 415) return v.badType;
    if (status === 413) return v.tooLarge;
    if (status === 503) return v.storage;
    if (status === 422 && e instanceof ClientApiError && e.code === 'INVALID_CAPTIONS') return v.badCaptions;
    return v.failed;
  };

  const run = async (from: number) => {
    const job = pending.current;
    if (!job) return;
    setError(null);
    setCanRetry(false);
    setProgress(from / job.file.size);
    try {
      await uploadChunks({
        file: job.file,
        from,
        chunkBytes: job.chunkBytes,
        put: xhrPutChunk((o) => `/api/v1/videos/${job.id}/chunks?offset=${o}`),
        received: () => bff(`/videos/${job.id}`, partVideoSchema).then((x) => x.receivedBytes),
        onProgress: (sent) => setProgress(sent / job.file.size),
      });
      pending.current = null;
      setProgress(null);
      await onChanged();
    } catch (e) {
      setProgress(null);
      setError(message(e));
      // A rejected file (wrong type) is gone on the server; anything else can resume.
      const fatal = e instanceof UploadError && (e.status === 415 || e.status === 404);
      if (fatal) pending.current = null;
      setCanRetry(!fatal);
    }
  };

  const start = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const created = await bff(`/lessons/${lessonId}/videos`, partVideoSchema, { method: 'POST', body: { partKey, fileName: file.name.slice(0, 200) || 'video', sizeBytes: file.size } });
      pending.current = { id: created.id, file, chunkBytes: created.chunkBytes ?? DEFAULT_CHUNK };
      await run(0);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const retry = async () => {
    const job = pending.current;
    if (!job) return;
    setBusy(true);
    try {
      const at = await bff(`/videos/${job.id}`, partVideoSchema).then((x) => x.receivedBytes);
      await run(at);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const uploadCaptions = (file: File) =>
    act(async () => {
      const res = await fetch(`/api/v1/videos/${video?.id ?? ''}/captions`, { method: 'PUT', headers: { 'content-type': 'text/vtt', accept: 'application/json' }, body: await file.text(), cache: 'no-store' });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
        throw new ClientApiError(res.status, body?.error?.code ?? 'UNKNOWN');
      }
    });

  const uploading = progress !== null;
  const pct = Math.round((progress ?? 0) * 100);

  return (
    <div className="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-white/60 p-2.5 dark:bg-panel">
      <Input
        ref={fileInput}
        type="file"
        accept={VIDEO_ACCEPT}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void start(f);
        }}
      />
      <Input
        ref={vttInput}
        type="file"
        accept=".vtt,text/vtt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void uploadCaptions(f);
        }}
      />
      <div className="flex items-center gap-2">
        <Film className="size-4 flex-none text-ink-muted" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium" dir="auto">
          {video && !uploading ? video.fileName : v.title}
        </span>
        {video && !uploading ? (
          <>
            <Button type="button" variant="ghost" size="icon-sm" aria-label={preview ? v.hidePreview : v.preview} title={preview ? v.hidePreview : v.preview} onClick={() => setPreview((p) => !p)} className={iconBtn}>
              {preview ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
            {video.hasCaptions ? (
              <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={v.removeCaptions} title={v.removeCaptions} onClick={() => void act(() => bff(`/videos/${video.id}/captions`, partVideoSchema, { method: 'DELETE' }))} className={iconBtn}>
                <X aria-hidden="true" />
              </Button>
            ) : null}
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={video.hasCaptions ? `${v.hasCaptions} · ${v.captions}` : v.captions} title={video.hasCaptions ? `${v.hasCaptions} · ${v.captions}` : v.captions} onClick={() => vttInput.current?.click()} className={video.hasCaptions ? `${iconBtn} text-brand-strong` : iconBtn}>
              <Captions aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={v.replace} title={v.replace} onClick={() => fileInput.current?.click()} className={iconBtn}>
              <RefreshCw aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              aria-label={v.remove}
              title={v.remove}
              onClick={() => {
                if (confirm(v.removeConfirm)) void act(() => bff(`/videos/${video.id}`, z.unknown(), { method: 'DELETE' }));
              }}
              className={`${iconBtn} text-danger`}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </>
        ) : !uploading ? (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => fileInput.current?.click()} className="rounded-lg">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
            {v.add}
          </Button>
        ) : null}
      </div>
      {uploading ? (
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <progress value={pct} max={100} aria-label={v.uploading.replace('{pct}', String(pct))} className="h-1.5 flex-1 appearance-none overflow-hidden rounded-full bg-line-soft [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-line-soft [&::-webkit-progress-value]:bg-brand" />
          <span className="flex-none tabular-nums">{v.uploading.replace('{pct}', String(pct))}</span>
        </div>
      ) : null}
      {video && !uploading ? (
        <Label htmlFor={reqId} className="font-normal leading-[inherit] select-auto flex items-center gap-2 text-sm text-ink-muted">
          <input id={reqId} type="checkbox" checked={video.required} disabled={busy} onChange={(e) => void act(() => bff(`/videos/${video.id}`, partVideoSchema, { method: 'PATCH', body: { required: e.target.checked } }))} className="size-4 accent-brand" />
          {v.required}
        </Label>
      ) : (
        <p className="text-xs text-subtle">{v.hint}</p>
      )}
      {preview && video && !uploading ? (
        // Same authorized stream students get; the backend checks access on every range request.
        <video controls playsInline preload="metadata" src={`/api/v1/videos/${video.id}/stream`} className="max-h-56 w-full rounded-lg bg-black">
          {video.hasCaptions ? <track kind="captions" default src={`/api/v1/videos/${video.id}/captions`} label={v.hasCaptions} /> : null}
        </video>
      ) : null}
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
          <span className="flex-1">{error}</span>
          {canRetry ? (
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void retry()} className="rounded-lg">
              <RotateCw aria-hidden="true" />
              {v.retry}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
