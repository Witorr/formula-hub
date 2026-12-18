import prisma from './prisma';
import { mapDbOperation } from './catalog';

export const catalogInclude = {
  equivalents: true,
  visualization: { include: { steps: { orderBy: { id: 'asc' } } } },
  translations: { select: { locale: true, content: true } },
} as const;

export const CATALOG_PAGE_SIZE = 100;

export async function loadCatalogPage(cursor?: string, limit = CATALOG_PAGE_SIZE) {
  const take = Math.max(1, Math.min(CATALOG_PAGE_SIZE, Math.floor(limit) || CATALOG_PAGE_SIZE));
  const rows = await prisma.generatedOperation.findMany({
    include: catalogInclude, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
  const page = rows.slice(0, take);
  return {
    data: page.map(row => mapDbOperation(row as unknown as Parameters<typeof mapDbOperation>[0])),
    nextCursor: rows.length > take ? page[page.length - 1].id : null,
  };
}

export async function loadCatalog() {
  return (await loadCatalogPage()).data;
}
