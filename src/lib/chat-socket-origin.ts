/**
 * The backend origin the browser opens the chat socket to (server env CHAT_SOCKET_ORIGIN, else API_BASE_URL):
 * https, or http only for localhost in development. Anything else gives undefined, and the chat has no socket.
 */
export function chatSocketOrigin(raw: string | undefined) {
  try {
    const u = new URL(raw ?? '');
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    return u.protocol === 'https:' || (u.protocol === 'http:' && local) ? u.origin : undefined;
  } catch {
    return undefined;
  }
}

/** The same origin for CSP connect-src: its https/http form and the ws/wss form a websocket uses. */
export const socketSources = (origin: string) => `${origin} ${origin.replace(/^http/, 'ws')}`;
