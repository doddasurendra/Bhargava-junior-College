import { z } from 'zod';
import { PERSONAL_INTENTS } from './nlu';

/** conversation context echoed back by the client: hints only, re-validated on the server every turn */
export const contextSchema = z
  .object({
    intent: z.enum(PERSONAL_INTENTS).nullable().optional(),
    date: z.object({ kind: z.enum(['today', 'yesterday', 'tomorrow', 'week', 'month', 'weekday']), day: z.number().int().min(-7).max(6).optional() }).nullable().optional(),
    subject: z.string().max(40).nullable().optional(),
    child: z.string().max(80).nullable().optional(),
    lang: z.enum(['en', 'te', 'hi']).nullable().optional(),
    topic: z.string().max(120).nullable().optional(),
  })
  .optional();
