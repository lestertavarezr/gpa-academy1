import { z } from 'zod';
import { startAttempt } from '@/src/server/attempts';

const body = z.strictObject({ procedureId: z.string().max(100), mode: z.enum(['guided', 'evaluation']) });

export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid_request' }, { status: 400 });
  const started = startAttempt(parsed.data.procedureId, parsed.data.mode);
  return started ? Response.json(started, { status: 201 }) : Response.json({ error: 'not_found' }, { status: 404 });
}
