import { z } from 'zod';
import { actionSchema } from '@/src/engine/engine';
import { recordAction } from '@/src/server/attempts';
import { currentUser } from '@/src/server/session';

const body = z.strictObject({ seq: z.number().int().nonnegative(), action: actionSchema });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'invalid_request' }, { status: 400 });
  const user = await currentUser();
  if (!user) return Response.json({ error: 'unauthenticated' }, { status: 401 });
  const result = await recordAction(user.id, (await params).id, parsed.data.seq, parsed.data.action);
  if (result === 'not_found') return Response.json({ error: 'not_found' }, { status: 404 });
  if ('conflict' in result) return Response.json({ view: result.conflict }, { status: 409 });
  return Response.json(result);
}
