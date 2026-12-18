export const locales = ['pt','en','fr','es'] as const;
export type Locale = typeof locales[number];
export const localeNames = { pt: 'Português', en: 'English', fr: 'Français', es: 'Español' };
export function readLocale(value: unknown): Locale {
  return locales.find(locale => locale === value) ?? 'pt';
}
export const pageInfo = {
  pt: { title: 'FormulaHub — Seu Glossário de Fórmulas Ativas', description: 'Glossário comparativo de fórmulas entre Excel, DAX, Power Fx, SQL e Python. Encontre equivalências, compare sintaxes e visualize fórmulas em ação.' },
  en: { title: 'FormulaHub — Your formula glossary', description: 'Compare Excel, DAX, Power Fx, SQL and Python formulas. Find equivalents and see how each formula works.' },
  fr: { title: 'FormulaHub — Votre glossaire de formules', description: 'Comparez les formules Excel, DAX, Power Fx, SQL et Python. Trouvez des équivalents et explorez chaque étape.' },
  es: { title: 'FormulaHub — Tu glosario de fórmulas', description: 'Compara fórmulas de Excel, DAX, Power Fx, SQL y Python. Encuentra equivalencias y visualiza cada paso.' },
};
