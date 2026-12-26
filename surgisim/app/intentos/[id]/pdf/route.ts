import { reportPdf } from '@/src/scoring/ReportPdf';
import { attemptReport } from '@/src/server/attempts';
import { currentUser } from '@/src/server/session';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  const report = user && (await attemptReport(user.id, (await params).id));
  if (!report) return new Response('No encontrado', { status: 404 });
  const day = new Date(report.startedAt).toISOString().slice(0, 10);
  return new Response(new Uint8Array(await reportPdf(report)), {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="reporte-${report.procedureId}-${day}.pdf"`,
      'cache-control': 'private, no-store',
    },
  });
}
