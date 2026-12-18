'use client';

import { useLocale } from '@/components/LocaleProvider';
import type { RefObject } from 'react';
import type { Language, Operation } from '@/data/formulas';
import { COMPARISON_LANGUAGES, type ComparisonState } from '@/lib/comparison';
import { LanguageIcon } from './LanguageIcon';

type Props = {
  state: ComparisonState;
  operation: Operation;
  buttons: RefObject<Partial<Record<Language, HTMLButtonElement>>>;
  onToggle: (language: Language) => void;
  disabled: boolean;
};
export function LanguageRail({ state, operation, buttons, onToggle, disabled }: Props) {
  const { t } = useLocale();
  return <div className="fh-compare-rail" role="group" aria-label={t("Linguagens da comparação")}>
    {COMPARISON_LANGUAGES.map(language => {
      const available = !!operation.equivalents[language];
      const selected = state.selected.includes(language);
      const phase = state.pending[language];
      const description = !available ? t("Implementação indisponível nesta operação") : phase === 'adding' ? t("Adicionando") : phase === 'removing' ? t("Removendo") : selected ? t("Remover da comparação") : t("Adicionar à comparação");
      return <button key={language} ref={button => { if (button) buttons.current[language] = button; else delete buttons.current[language]; }} className="fh-compare-language" data-language={language} data-transition={phase} aria-pressed={selected} aria-label={`${language}: ${description}`} aria-disabled={!available || disabled} disabled={disabled} title={`${language} · ${description}`} onClick={() => { if (available) onToggle(language); }}>
        <span aria-hidden="true"><LanguageIcon language={language} /></span><span className="fh-rail-tooltip">{language}<small>{description}</small></span>
      </button>;
    })}
  </div>;
}
