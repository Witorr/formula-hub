'use client';

import { useLocale } from '@/components/LocaleProvider';
import { useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Columns2, Play } from 'lucide-react';
import type { Operation, Language } from '@/data/formulas';
import { visualizations } from '@/data/visualizations';
import { LanguagePanel } from './FormulaLanguagePanel';
import type { ComparisonOrigin } from '@/lib/comparison';


type Props = { operation: Operation; compareMode: boolean; onVisualize: (language: Language) => void; onCompare?: (language: Language, origin: ComparisonOrigin) => void };
export function FormulaCard({ operation, compareMode, onVisualize, onCompare }: Props) {
  const { t } = useLocale();
  const languages = Object.keys(operation.equivalents) as Language[];
  const [selected, setSelected] = useState<Language>('Excel');
  const active = operation.equivalents[selected] ? selected : languages[0];
  const hasViz = !!(operation.visualization || visualizations[operation.id])?.steps.length;
  const id = useId();
  const reduced = useReducedMotion();
  const tabs = useRef<HTMLDivElement>(null);
  return <article className="fh-formula-card" aria-labelledby={`${id}-title`}>
    <div className="fh-card-header">
      <div className="fh-card-category-row"><span className="fh-card-category">{t(operation.category)}</span>{onCompare && <button className="fh-card-compare" aria-label={t("Comparar linguagens de {0}", operation.name)} aria-haspopup="dialog" onClick={event => {
        const title = event.currentTarget.closest('article')?.querySelector('h3');
        const rect = (title || event.currentTarget).getBoundingClientRect();
        onCompare(active, { left: rect.left, top: rect.top, width: rect.width, height: rect.height });
      }}><Columns2 size={14} aria-hidden="true" /></button>}</div>
      <h3 id={`${id}-title`}>{operation.name}</h3>
      <p className="fh-card-description">{operation.description}</p>
      {hasViz && <button className="fh-button fh-visualize" onClick={() => onVisualize(active)}><Play size={13} aria-hidden="true" />{t("Ver em ação")}</button>}
    </div>
    {compareMode ? <div className="fh-card-comparison">{languages.map(language => <section key={language} className="fh-comparison-panel" aria-label={language}><span className="fh-language-badge" data-language={language}>{language}</span><LanguagePanel operation={operation} language={language} /></section>)}</div> : <>
      <div className="fh-card-tabs" role="tablist" aria-label={t("Linguagem de {0}", operation.name)} ref={tabs} onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const current = languages.indexOf(active);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? languages.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + languages.length) % languages.length;
        setSelected(languages[next]); tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
      }}>{languages.map(language => <button key={language} id={`${id}-${language.replaceAll(' ', '-')}`} type="button" role="tab" data-language={language} aria-selected={active === language} aria-controls={`${id}-panel`} tabIndex={active === language ? 0 : -1} onClick={() => setSelected(language)}>{language}</button>)}</div>
      <motion.div layout={reduced ? false : 'size'} transition={{ duration: .3, ease: [.22, 1, .36, 1] }} className="fh-panel-container" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active.replaceAll(' ', '-')}`} tabIndex={0}>
        <AnimatePresence initial={false} mode="wait"><motion.div key={active} initial={{ opacity: 0, y: reduced ? 0 : 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -3 }} transition={{ duration: reduced ? 0 : .14 }}><LanguagePanel operation={operation} language={active} /></motion.div></AnimatePresence>
      </motion.div>
    </>}
  </article>;
}
