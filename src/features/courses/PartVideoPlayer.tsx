'use client';

import { RotateCw, TriangleAlert } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { CompanionVideo } from './companion-view';

/** Progress is saved this often while playing (plus on pause, end and failure) so the lesson can resume. */
const SAVE_EVERY_MS = 10_000;

/** A part's video in the material panel: native controls (fullscreen, captions, mobile inline), resume, failure retry. */
export function PartVideoPlayer({ video, labels }: { video: CompanionVideo; labels: { failed: string; retry: string; captions: string } }) {
  const ref = useRef<HTMLVideoElement>(null);
  const saved = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const report = (event: Parameters<CompanionVideo['onEvent']>[0]) => {
    const el = ref.current;
    if (!el) return;
    video.onEvent(event, el.currentTime, Number.isFinite(el.duration) ? el.duration : 0);
  };

  if (failed) {
    return (
      <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-ink-muted">
        <TriangleAlert className="size-6 text-danger" aria-hidden="true" />
        <p>{labels.failed}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setFailed(false);
            setAttempt((a) => a + 1);
          }}
          className="rounded-lg"
        >
          <RotateCw aria-hidden="true" />
          {labels.retry}
        </Button>
      </div>
    );
  }
  return (
    <video
      key={attempt}
      ref={ref}
      controls
      playsInline
      preload="metadata"
      src={`/api/v1/videos/${video.id}/stream`}
      className="size-full min-h-0 flex-1 bg-black object-contain"
      onLoadedMetadata={(e) => {
        const el = e.currentTarget;
        // Resume where the learner stopped, unless that was the very end.
        if (video.position > 0 && video.position < el.duration - 2) el.currentTime = video.position;
      }}
      onPlay={() => report('play')}
      onPause={(e) => {
        if (!e.currentTarget.ended) report('pause');
      }}
      onEnded={() => report('ended')}
      onTimeUpdate={() => {
        if (Date.now() - saved.current < SAVE_EVERY_MS) return;
        saved.current = Date.now();
        report('progress');
      }}
      onError={() => {
        setFailed(true);
        report('failed');
      }}
    >
      {video.hasCaptions ? <track kind="captions" default src={`/api/v1/videos/${video.id}/captions`} label={labels.captions} /> : null}
    </video>
  );
}
