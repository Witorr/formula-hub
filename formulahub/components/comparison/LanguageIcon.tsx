import Image from 'next/image';
import { ChartNoAxesCombined, Code2, Database, Table2, Zap } from 'lucide-react';
import type { Language } from '@/data/formulas';

export const LANGUAGE_LABELS: Record<Language, string> = {
  Excel: 'Planilha eletrônica', DAX: 'Power BI', 'Power Fx': 'Power Apps', SQL: 'Banco de dados', Python: 'Pandas / NumPy',
};
export function LanguageIcon({ language }: { language: Language }) {
  if (language === 'Excel') return <Image src="/icons/excel.svg" alt="" width={22} height={22} />;
  if (language === 'DAX') return <Image src="/icons/power-bi.svg" alt="" width={22} height={22} />;
  if (language === 'Power Fx') return <Image src="/icons/power-apps.png" alt="" width={22} height={22} />;
  const Icon = { SQL: Database, Python: Code2, Excel: Table2, DAX: ChartNoAxesCombined, 'Power Fx': Zap }[language];
  return <Icon size={20} aria-hidden="true" />;
}
