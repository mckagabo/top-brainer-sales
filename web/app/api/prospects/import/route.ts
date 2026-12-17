import { revalidatePath } from 'next/cache';
import { people, requireAdmin } from '@/lib/admin';
import { apply, preview, readRows, SheetError } from '@/lib/sheets';

export async function POST(req: Request) {
  const user = await requireAdmin();
  const f = await req.formData();
  const file = f.get('file');
  try {
    if (!(file instanceof File)) throw new SheetError('Choose a file first.');
    const rows = await readRows(file);
    if (f.get('step') !== 'import') return Response.json({ plan: await preview(rows) });
    const owner = String(f.get('owner') || '') || null;
    if (owner && !(await people()).some(u => u.id === owner && u.active)) throw new SheetError('Choose an active person.');
    const use = new Set<string>(JSON.parse(String(f.get('useFile') || '[]')));
    const done = await apply(rows, use, owner, user.first_name || 'an admin');
    revalidatePath('/', 'layout');
    return Response.json({ done });
  } catch (e) {
    if (e instanceof SheetError) return Response.json({ error: e.message }, { status: 400 });
    console.error('prospect import', e);
    return Response.json({ error: 'Something went wrong while reading or saving. Upload the same file again: rows that already went in won’t be added twice.' }, { status: 500 });
  }
}
