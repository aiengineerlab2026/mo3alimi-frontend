import { io, type Socket } from 'socket.io-client';
import { chatSocketTicket } from './actions';

const PATH = '/api/v1/chat/socket';
type ChatEvent = { id: string; event: string; data: unknown };
let socket: Promise<Socket> | null = null;

/** One socket per tab, opened on first use; each (re)connect spends a fresh ticket. */
function connect(): Promise<Socket> {
  socket ??= chatSocketTicket().then((first) => {
    if (!first) throw new Error('UNAUTHENTICATED');
    let next: { ticket: string } | null = { ticket: first.ticket };
    const s = io(first.url, {
      path: PATH,
      transports: ['websocket'],
      auth: (cb) => {
        const now = next;
        next = null;
        if (now) return cb(now);
        void chatSocketTicket().then(
          (t) => cb({ ticket: t?.ticket ?? '' }),
          () => cb({ ticket: '' }),
        );
      },
    });
    return new Promise<Socket>((resolve, reject) => {
      s.once('connect', () => resolve(s));
      s.once('connect_error', (e) => {
        s.close();
        reject(new Error(e.message === 'UNAUTHENTICATED' ? 'UNAUTHENTICATED' : 'UNKNOWN'));
      });
    });
  });
  socket.catch(() => {
    socket = null; // try again on the next message
  });
  return socket;
}

/** Sends one chat message and yields its reply events (delta, title, suggestions, created, done, error) as they come. */
export async function* socketReply(conversationId: string, content: string, attachments: number, signal: AbortSignal): AsyncIterable<{ event: string; data: unknown }> {
  const s = await connect();
  const id = crypto.randomUUID();
  const queue: { event: string; data: unknown }[] = [];
  let wake: (() => void) | null = null;
  let over = false;
  const push = (e: { event: string; data: unknown }) => {
    queue.push(e);
    wake?.();
  };
  const onChat = (e: ChatEvent) => {
    if (e.id !== id) return;
    push(e);
    if (e.event === 'done' || e.event === 'error') over = true;
  };
  const onDrop = () => {
    push({ event: 'error', data: { code: 'UNKNOWN' } });
    over = true;
  };
  const onAbort = () => {
    s.emit('chat:stop');
    over = true;
    wake?.();
  };
  s.on('chat', onChat);
  s.on('disconnect', onDrop);
  signal.addEventListener('abort', onAbort);
  try {
    s.emit('chat:send', { id, conversationId, content, attachments });
    for (;;) {
      while (queue.length) yield queue.shift() as { event: string; data: unknown };
      if (over || signal.aborted) return;
      await new Promise<void>((r) => (wake = r));
      wake = null;
    }
  } finally {
    s.off('chat', onChat);
    s.off('disconnect', onDrop);
    signal.removeEventListener('abort', onAbort);
  }
}
