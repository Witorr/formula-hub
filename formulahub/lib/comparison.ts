import type { Language, Operation } from '@/data/formulas';

export const COMPARISON_LANGUAGES: readonly Language[] = ['Excel', 'DAX', 'Power Fx', 'SQL', 'Python'];
export type ComparisonOrigin = { left: number; top: number; width: number; height: number };
export type LanguageTransition = 'adding' | 'removing';
export type ComparisonState = {
  open: boolean;
  operationId: string | null;
  selected: Language[];
  expanded: boolean;
  pending: Partial<Record<Language, LanguageTransition>>;
  origin: ComparisonOrigin | null;
};
export const initialComparisonState: ComparisonState = {
  open: false, operationId: null, selected: [], expanded: true, pending: {}, origin: null,
};
export type ComparisonAction =
  | { type: 'open'; operation: Operation; language?: Language; origin?: ComparisonOrigin }
  | { type: 'close' }
  | { type: 'operation'; id: string }
  | { type: 'toggle'; language: Language; available: boolean }
  | { type: 'expand' }
  | { type: 'settled'; language: Language; transition: LanguageTransition };

export function selectedImplementations(state: ComparisonState, operation: Operation): Language[] {
  return COMPARISON_LANGUAGES.filter(language => state.selected.includes(language) && !!operation.equivalents[language]);
}

export function comparisonReducer(state: ComparisonState, action: ComparisonAction): ComparisonState {
  switch (action.type) {
    case 'open': {
      const sameOperation = state.operationId === action.operation.id;
      const defaults = [action.language, 'Excel', 'DAX', 'Python'] as Array<Language | undefined>;
      const retained = action.language && action.operation.equivalents[action.language] ? [...new Set([...state.selected, action.language])] : state.selected;
      const selected = sameOperation ? retained : [...new Set(defaults.filter((language): language is Language => !!language && !!action.operation.equivalents[language]))].slice(0, 3);
      return { ...state, open: true, expanded: true, operationId: action.operation.id, selected, pending: Object.fromEntries(selected.filter(language => !!action.operation.equivalents[language]).map(language => [language, 'adding' as const])), origin: action.origin || null };
    }
    case 'close': return { ...state, open: false, pending: {}, origin: null };
    case 'operation': return { ...state, operationId: action.id, pending: {} };
    case 'expand': return { ...state, expanded: !state.expanded, pending: {} };
    case 'toggle': {
      if (!action.available) return state;
      const removing = state.selected.includes(action.language);
      const pending = { ...state.pending };
      if (removing && !state.expanded) delete pending[action.language];
      else pending[action.language] = removing ? 'removing' : 'adding';
      return { ...state, expanded: true, selected: removing ? state.selected.filter(language => language !== action.language) : [...state.selected, action.language], pending };
    }
    case 'settled': {
      if (state.pending[action.language] !== action.transition) return state;
      const pending = { ...state.pending }; delete pending[action.language];
      return { ...state, pending };
    }
  }
}
