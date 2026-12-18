import prisma from './prisma';
import { mapDbOperation } from './catalog';

export const catalogInclude = {
  equivalents: true,
  visualization: { include: { steps: { orderBy: { id: 'asc' } } } },
  translations: { select: { locale: true, content: true } },
} as const;

export async function loadCatalog() {
  const rows = await prisma.generatedOperation.findMany({
    include: catalogInclude, orderBy: { createdAt: 'desc' },
  });
  return rows.map(row => mapDbOperation(row as unknown as Parameters<typeof mapDbOperation>[0]));
}
