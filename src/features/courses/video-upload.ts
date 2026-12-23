/** Sends one chunk at `offset`; resolves to the bytes the server now holds. `onBytes` reports progress inside the chunk. */
export type PutChunk = (offset: number, chunk: Blob, onBytes: (sent: number) => void) => Promise<number>;

/**
 * Resumable chunked upload: sends `file` from `from` in `chunkBytes` pieces. A failed chunk is retried (after
 * asking the server how much it has, so a chunk that did arrive is not sent twice) up to `retries` times in a row.
 */
export async function uploadChunks(opts: {
  file: Blob;
  from: number;
  chunkBytes: number;
  put: PutChunk;
  received: () => Promise<number>;
  onProgress: (sent: number) => void;
  retries?: number;
  wait?: (ms: number) => Promise<void>;
}): Promise<void> {
  const { file, chunkBytes, put, onProgress } = opts;
  const wait = opts.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  let offset = opts.from;
  let failures = 0;
  while (offset < file.size) {
    try {
      const end = Math.min(offset + chunkBytes, file.size);
      const at = offset;
      offset = await put(at, file.slice(at, end), (sent) => onProgress(at + sent));
      failures = 0;
      onProgress(offset);
    } catch (e) {
      if (++failures > (opts.retries ?? 3)) throw e;
      await wait(500 * 2 ** failures);
      offset = await opts.received().catch(() => offset);
    }
  }
}

/** PUT one chunk with upload progress (fetch has none). Throws on any non-2xx answer. */
export const xhrPutChunk =
  (url: (offset: number) => string): PutChunk =>
  (offset, chunk, onBytes) =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url(offset));
      xhr.setRequestHeader('content-type', 'application/octet-stream');
      xhr.upload.onprogress = (e) => onBytes(e.loaded);
      xhr.onload = () => {
        if (xhr.status < 200 || xhr.status >= 300) return reject(new UploadError(xhr.status, codeOf(xhr.responseText)));
        try {
          resolve((JSON.parse(xhr.responseText) as { receivedBytes: number }).receivedBytes);
        } catch {
          reject(new UploadError(xhr.status, 'BAD_RESPONSE'));
        }
      };
      xhr.onerror = () => reject(new UploadError(0, 'NETWORK'));
      xhr.send(chunk);
    });

export class UploadError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

function codeOf(body: string) {
  try {
    return (JSON.parse(body) as { error?: { code?: string } }).error?.code ?? 'UPLOAD_FAILED';
  } catch {
    return 'UPLOAD_FAILED';
  }
}
