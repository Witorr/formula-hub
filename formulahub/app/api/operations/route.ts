import { NextResponse } from 'next/server';
import { loadCatalog } from '@/lib/db-catalog';
import { readLocale } from '@/lib/locales';
import { localize } from '@/lib/catalog';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const locale = readLocale(new URL(req.url).searchParams.get('locale'));
    const mappedOperations = (await loadCatalog()).map(op => localize(op, locale));
    return NextResponse.json({ success: true, data: mappedOperations });
  } catch (error: any) {
    console.error('Erro ao buscar operações geradas:', error);
    return NextResponse.json({ error: 'Erro ao buscar operações geradas' }, { status: 500 });
  }
}
