import 'server-only';
import { z } from 'zod';

// Server-only configuration. Anything prefixed NEXT_PUBLIC_ ships to the browser: never put secrets there.
export const serverEnv = z
  .object({ API_BASE_URL: z.url().default('http://localhost:4000'), CHAT_SOCKET_ORIGIN: z.url().optional() })
  .parse(process.env);
