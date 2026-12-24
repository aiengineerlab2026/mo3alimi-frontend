import { z } from 'zod';

export const profileSchema = z.object({ username: z.string(), displayName: z.string(), email: z.string().nullable() });
export type Profile = z.infer<typeof profileSchema>;
