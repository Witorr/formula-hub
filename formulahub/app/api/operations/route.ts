import { NextResponse } from 'next/server';
import { loadCatalogPage } from '@/lib/db-catalog';
import { readLocale } from '@/lib/locales';
import { localize } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const cursor = params.get('cursor') || undefined;
    if (cursor && !/^[a-zA-Z0-9_-]{1,100}$/.test(cursor)) return NextResponse.json({ error: 'Consulta inválida.' }, { status: 400 });
    const limit = params.has('limit') ? Number(params.get('limit')) : 100;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return NextResponse.json({ error: 'Consulta inválida.' }, { status: 400 });
    const locale = readLocale(params.get('locale'));
    const page = await loadCatalogPage(cursor, limit);
    const mappedOperations = page.data.map(op => localize(op, locale));
    return NextResponse.json({ success: true, data: mappedOperations, nextCursor: page.nextCursor }, { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60' } });
  } catch (error: any) {
    console.error('Erro ao buscar operações geradas:', error);
    return NextResponse.json({ error: 'Erro ao buscar operações geradas' }, { status: 500 });
  }
}
