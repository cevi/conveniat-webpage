import { z } from 'zod';

export const HitobitoNextAuthUserSchema = z.object({
  uuid: z.string().min(1),
  group_ids: z.array(z.number()),
  /** every group the person is in, see `Session['user']['member_group_ids']` */
  member_group_ids: z.array(z.number()).optional(),
  /** Unix seconds when admin mode ends; missing without it */
  admin_mode_until: z.number().optional(),
  email: z.email(),
  name: z.string().min(1),
  nickname: z.string().nullish(),
});

export type HitobitoNextAuthUser = z.infer<typeof HitobitoNextAuthUserSchema>;
