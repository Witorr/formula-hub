'use client';

import { useLocale } from '@/components/LocaleProvider';
import { useRef } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, LoaderCircle, Search, Sparkles, X } from 'lucide-react';
import { useDialogFocus } from '@/components/hooks/useDialogFocus';
import { AIEmptyState, AITranslator, type GenerationState } from '@/components/AITranslator';
import type { Language, Operation } from '@/data/formulas';
import type { ComparisonOrigin } from '@/lib/comparison';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  search: string;
  setSearch: (value: string) => void;
  filtered: Operation[];
  intent: 'search' | 'generate';
  setIntent: (value: 'search' | 'generate') => void;
  generation: GenerationState;
  onGenerate: () => void;
  onResetGeneration: () => void;
  activeCategory: string | null;
  setActiveCategory: (value: string | null) => void;
  allCategories: string[];
  queryMatchCount: number;
  onSelectFormula: (name: string) => void;
  onVisualize: (operation: Operation, language: Language) => void;
  onCompare: (operation: Operation, language: Language, origin: ComparisonOrigin) => void;
};

export function SpotlightSearch({ isOpen, onClose, search, setSearch, filtered, intent, setIntent, generation, onGenerate, onResetGeneration, activeCategory, setActiveCategory, allCategories, queryMatchCount, onSelectFormula, onVisualize, onCompare }: Props) {
  const { t } = useLocale();
  const dialogRef = useDialogFocus(isOpen);
  const inputRef = useRef<HTMLInputElement>(null);
  const reduced = useReducedMotion();
  const busy = generation.status === 'loading';
  const showGeneration = intent === 'generate';
  const review = () => { setIntent('search'); inputRef.current?.focus(); };
  const prepareGeneration = () => { setIntent('generate'); inputRef.current?.focus(); };

  return <AnimatePresence>{isOpen && <motion.div className="fh-spotlight-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .2 }}>
    <div className="fh-spotlight-backdrop" onClick={onClose} aria-hidden="true" />
    <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="fh-search-title" aria-describedby="fh-search-description" tabIndex={-1} className="fh-spotlight-shell" initial={{ y: reduced ? 0 : 18, scale: reduced ? 1 : .985 }} animate={{ y: 0, scale: 1 }} exit={{ y: reduced ? 0 : 10, opacity: 0 }} onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); return; }
      if (showGeneration || event.target !== inputRef.current && !(event.target instanceof HTMLElement && event.target.closest('[data-search-result]'))) return;
      const results = [...(dialogRef.current?.querySelectorAll<HTMLButtonElement>('[data-search-result]') || [])];
      const index = results.indexOf(document.activeElement as HTMLButtonElement);
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
        event.preventDefault();
        const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : results.length - 1) : (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        results[next]?.focus();
      }
    }}>
      <header className="fh-spotlight-heading">
        <span className="fh-brand-mark" aria-hidden="true"><Image src="/assets/rebrand/formula-mark.svg" alt="" width={27} height={27} /></span>
        <div><h2 id="fh-search-title">{t("Encontre sua próxima fórmula")}</h2><p id="fh-search-description">{t("Explore o catálogo ou descreva o que precisa.")}</p></div>
        <button className="fh-icon-button" onClick={onClose} aria-label={t("Fechar busca e geração")}><X size={19} /></button>
      </header>
      <div className="fh-spotlight-tools">
        <div className="fh-search-modes" role="group" aria-label={t("Modo do painel")}><button aria-pressed={!showGeneration} onClick={review}><Search size={14} aria-hidden="true" />{t("Buscar no catálogo")}</button><button aria-pressed={showGeneration} onClick={prepareGeneration}><Sparkles size={14} aria-hidden="true" />{t("Gerar com IA")}{busy && <span className="fh-ai-activity" aria-label={t("Geração em andamento")} />}</button></div>
        <form className="fh-spotlight-search" role="search" onSubmit={event => { event.preventDefault(); if (showGeneration) { if (!busy && generation.status !== 'success') onGenerate(); } else if (filtered[0]) onSelectFormula(filtered[0].name); }}>
          <Search size={19} aria-hidden="true" />
          <label htmlFor="fh-workspace-search" className="sr-only">{showGeneration ? t("Descreva a fórmula que deseja gerar") : t("Buscar fórmula, sintaxe ou exemplo")}</label>
          <input ref={inputRef} id="fh-workspace-search" data-dialog-autofocus type="search" placeholder={showGeneration ? t("Ex.: somar as vendas pagas de cada cliente…") : t("Busque por PROCV, SOMASE, IF…")} minLength={showGeneration ? 2 : undefined} maxLength={showGeneration ? 100 : undefined} value={search} onChange={event => setSearch(event.target.value)} disabled={showGeneration && (busy || generation.status === 'success')} />
          {search && !busy && (!showGeneration || generation.status !== 'success') && <button type="button" className="fh-icon-button" onClick={() => { setSearch(''); inputRef.current?.focus(); }} aria-label={t("Limpar pesquisa")}><X size={16} /></button>}
          <button className="fh-button" type="button" disabled={showGeneration && (busy || search.trim().length < 2 || generation.status === 'success')} onClick={showGeneration ? onGenerate : prepareGeneration}>{busy && showGeneration ? <LoaderCircle size={15} className="fh-ai-spinner" /> : <Sparkles size={15} aria-hidden="true" />}<span>{busy && showGeneration ? t("Preparando…") : t("Gerar com IA")}</span></button>
        </form>
        {!showGeneration && <div className="fh-category-filters fh-spotlight-categories" role="group" aria-label={t("Filtrar resultados por categoria")}>{[null, ...allCategories].map(category => <button key={category || 'all'} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category ? t(category) : t("Todas")}</button>)}</div>}
      </div>
      <div className="fh-spotlight-body" aria-busy={showGeneration && busy}>
        <AnimatePresence mode="wait" initial={false}><motion.div key={showGeneration ? `generate-${generation.status}` : 'search'} initial={{ opacity: 0, y: reduced ? 0 : 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .15 }}>
          {showGeneration ? <AITranslator state={generation} query={search} onGenerate={onGenerate} onReset={() => { onResetGeneration(); setSearch(''); requestAnimationFrame(() => inputRef.current?.focus()); }} onSelect={onSelectFormula} onVisualize={onVisualize} onCompare={onCompare} /> : <>
            <p className="fh-spotlight-count" role="status">{filtered.length} {filtered.length === 1 ? t("fórmula encontrada") : t("fórmulas encontradas")}{activeCategory ? ` ${t("em")} ${t(activeCategory)}` : ''}</p>
            {filtered.length ? <div className="fh-spotlight-results">{filtered.map(operation => <button key={operation.id} data-search-result onClick={() => onSelectFormula(operation.name)} className="fh-search-result">
              <span className="fh-card-category">{t(operation.category)}</span><h3>{operation.name}</h3><p>{operation.description}</p><span className="fh-search-result-link">{t("Explorar fórmula")}<ArrowUpRight size={15} aria-hidden="true" /></span>
            </button>)}</div> : search.trim() && queryMatchCount === 0 ? <AIEmptyState onGenerate={prepareGeneration} onReview={() => inputRef.current?.focus()} /> : <div className="fh-ai-preparation"><h3>{t("Nenhum resultado nesta categoria.")}</h3><p>{t("Remova o filtro para explorar as fórmulas disponíveis.")}</p><button className="fh-outline-button" onClick={() => setActiveCategory(null)}>{t("Remover categoria")}</button></div>}
          </>}
        </motion.div></AnimatePresence>
      </div>
      <footer className="fh-spotlight-footer"><span>{showGeneration ? t("Uma operação. Excel, DAX, Power Fx, SQL e Python.") : t("↑ ↓ para navegar · Enter para selecionar")}</span><span>{t("Esc para fechar")}</span></footer>
    </motion.div>
  </motion.div>}</AnimatePresence>;
}
