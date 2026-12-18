import { HomeClient } from '@/components/HomeClient';
import { loadCatalog } from '@/lib/db-catalog';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const initialDynamicOperations = await loadCatalog().catch(error => {
    console.error('Erro ao buscar operações do banco:', error);
    return [];
  });
  return <HomeClient initialDynamicOperations={initialDynamicOperations} />;
}
