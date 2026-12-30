import { z } from 'zod';

export const HitobitoNextAuthUserSchema = z.object({
  uuid: z.string().min(1),
  group_ids: z.array(z.number()),
  email: z.email(),
  name: z.string().min(1),
  nickname: z.string().nullish(),
  /** Unix seconds of the login with Cevi.DB, see `admin-rights-lifetime.ts`. */
  signed_in_at: z.number().optional(),
});

export type HitobitoNextAuthUser = z.infer<typeof HitobitoNextAuthUserSchema>;
