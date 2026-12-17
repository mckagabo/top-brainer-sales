import { requireAdmin } from '@/lib/admin';
import { workbook } from '@/lib/sheets';

export async function GET(req: Request) {
  await requireAdmin();
  const empty = new URL(req.url).searchParams.has('template');
  const name = empty ? 'topbrainer-prospects-template.xlsx' : `topbrainer-prospects-${new Date().toISOString().slice(0, 10)}.xlsx`;
  return new Response(new Uint8Array(await workbook(empty)), { headers: {
    'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'no-store',
  } });
}
