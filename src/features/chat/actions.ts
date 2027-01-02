'use server';

import { z } from 'zod';
import { apiFetch } from '@/lib/api/server';
import { chatSocketOrigin } from '@/lib/chat-socket-origin';
import { serverEnv } from '@/lib/server-env';
import { getToken } from '@/lib/session';

/**
 * What the browser needs to open the chat socket: the backend origin and a one-use, one-minute ticket fetched here
 * with the session. The session token itself never reaches the browser.
 */
export async function chatSocketTicket(): Promise<{ url: string; ticket: string } | null> {
  const token = await getToken();
  const url = chatSocketOrigin(serverEnv.CHAT_SOCKET_ORIGIN ?? serverEnv.API_BASE_URL);
  if (!token || !url) return null;
  const { ticket } = await apiFetch('/api/v1/auth/socket-ticket', z.object({ ticket: z.string().min(1).max(200) }), { method: 'POST', headers: { authorization: `Bearer ${token}` } });
  return { url, ticket };
}
