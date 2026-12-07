import { z } from 'zod';
import { NEWS_LANGUAGES } from '../domain/news';

export const newsHeadlinesQuerySchema = z.object({
  lang: z.enum(NEWS_LANGUAGES).default('en'),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});
export type NewsHeadlinesQuery = z.infer<typeof newsHeadlinesQuerySchema>;
