import type { Operation, FormulaExample } from '../data/formulas';
import { visualizations } from '../data/visualizations';
import staticTranslations from '../data/translations.json';
import type { Locale } from './locales';

const dictionaries: Record<string, Operation['translations']> = staticTranslations;

export function mapDbOperation(row: Pick<Operation, 'id' | 'name' | 'category' | 'description'> & {
  equivalents: FormulaExample[];
  visualization?: Operation['visualization'];
  translations?: {locale: string; content: Record<string,string>}[];
}): Operation {
  return {
    id: row.id, name: row.name, category: row.category, description: row.description,
    equivalents: Object.fromEntries(row.equivalents.map(({language, syntax, description, example}) =>
      [language, {language, syntax, description, example}])) as Operation['equivalents'],
    visualization: row.visualization,
    translations: Object.fromEntries((row.translations ?? []).map(({locale, content})=>[locale,content])),
  };
}

export function localize(op: Operation, locale: Locale): Operation {
  const dict = locale === 'pt' ? undefined : { ...dictionaries[op.id]?.[locale], ...op.translations?.[locale] };
  const text = (s: string) => dict && Object.hasOwn(dict, s) ? dict[s] : s;
  const viz = op.visualization ?? visualizations[op.id];
  const equivalents = { ...op.equivalents };
  for (const eq of Object.values(op.equivalents)) {
    const code = (s: string) => {
      const value = text(s);
      // Legacy PT examples use commas. Leave quoted literals and decimal commas intact.
      return eq.language === 'Excel' && locale === 'pt' && !value.includes(';')
        ? value.replace(/"(?:[^"]|"")*"|, (?=\S)/g, token => token === ', ' ? '; ' : token)
        : value;
    };
    equivalents[eq.language] = { ...eq, syntax: code(eq.syntax), example: code(eq.example), description: text(eq.description) };
  }
  return {
    ...op, equivalents, name: text(op.name), description: text(op.description),
    visualization: viz && {
      headers: viz.headers.map(text),
      rows: viz.rows.map(row => row.map(cell => typeof cell === 'string' ? text(cell) : cell)),
      steps: viz.steps.map(step => ({
        ...step, label: text(step.label), description: text(step.description),
        resultValue: typeof step.resultValue === 'string' ? text(step.resultValue) : step.resultValue,
      })),
    },
  };
}

export const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

export function searchIndex(op: Operation) {
  const fields = [op.name, op.description, ...Object.values(op.equivalents).flatMap(eq=>[eq.syntax, eq.example])];
  const dictionariesForOp = Object.values({ ...dictionaries[op.id], ...op.translations });
  return normalize([...fields, ...dictionariesForOp.flatMap(dict=>fields.map(key=>dict[key]))].join('\n'));
}
