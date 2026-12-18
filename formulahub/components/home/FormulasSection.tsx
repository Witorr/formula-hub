'use client';

import { useLocale } from '@/components/LocaleProvider';
import type { RefObject } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight, Columns2, Search, X } from 'lucide-react';
import type { Language, Operation } from '@/data/formulas';
import type { ComparisonOrigin } from '@/lib/comparison';
import { FormulaCard } from '@/components/FormulaCard';
import { AIEmptyState } from '@/components/AITranslator';
import { PlexusBackground } from './PlexusBackground';

type Props = {
  sectionRef: RefObject<HTMLElement | null>;
  filtered: Operation[];
  paginatedOperations: Operation[];
  paginationItems: Array<number | 'ellipsis'>;
  onCompare: (operation?: Operation, language?: Language, origin?: ComparisonOrigin) => void;
  currentPage: number;
  totalPages: number;
  search: string;
  setSearch: (value: string) => void;
  activeCategory: string | null;
  setActiveCategory: (value: string | null) => void;
  allCategories: string[];
  onChangePage: (page: number) => void;
  onVisualize: (operation: Operation, language: Language) => void;
  queryMatchCount: number;
  onGenerate: () => void;
};

export function FormulasSection({ sectionRef, filtered, paginatedOperations, paginationItems, onCompare, currentPage, totalPages, search, setSearch, activeCategory, setActiveCategory, allCategories, onChangePage, onVisualize, onGenerate, queryMatchCount }: Props) {
  const { t } = useLocale();
  const reduced = useReducedMotion();
  return <section id="formulas" ref={sectionRef} className="fh-catalog" aria-labelledby="formulas-title">
    <PlexusBackground />
    <div className="fh-content fh-catalog-content">
      <motion.div className="fh-catalog-heading" initial={{ opacity: 0, y: reduced ? 0 : 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .3 }} transition={{ duration: reduced ? 0 : .55 }}>
        <div><p className="fh-section-index">{t("02 / EXPLORE AS POSSIBILIDADES")}</p><h2 id="formulas-title">{t("Todas as")} <span>{t("fórmulas.")}</span></h2><p className="fh-result-count" role="status" aria-live="polite">{filtered.length} {filtered.length === 1 ? t("fórmula encontrada") : t("fórmulas encontradas")}{activeCategory ? ` ${t("em")} ${t(activeCategory)}` : ` ${t("para explorar")}`}</p></div>
        <button className="fh-outline-button fh-compare-toggle" aria-haspopup="dialog" disabled={!filtered.length} onClick={() => onCompare()}><Columns2 size={15} aria-hidden="true" />{t("Comparar linguagens")}</button>
      </motion.div>
      <div className="fh-filter-bar">
        <div className="fh-catalog-search"><Search size={16} aria-hidden="true" /><label htmlFor="formula-search" className="sr-only">{t("Filtrar fórmulas por nome, sintaxe ou exemplo")}</label><input id="formula-search" type="search" placeholder={t("Filtrar fórmulas…")} value={search} onChange={event => setSearch(event.target.value)} />{search && <button className="fh-icon-button" onClick={() => setSearch('')} aria-label={t("Limpar pesquisa")}><X size={15} /></button>}</div>
        <div className="fh-category-filters" role="group" aria-label={t("Filtrar por categoria")}>{[null, ...allCategories].map(category => <button key={category || 'all'} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(activeCategory === category ? null : category)}>{category ? t(category) : t("Todas")}</button>)}</div>
      </div>
      <motion.div layout={reduced ? false : 'size'} className="fh-formula-grid">
        <AnimatePresence initial={false} mode="popLayout">{paginatedOperations.map((operation, index) => <motion.div key={operation.id} layout={reduced ? false : 'position'} className="fh-card-position" initial={{ opacity: 0, y: reduced ? 0 : 12 }} whileInView={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: reduced ? 1 : .98 }} viewport={{ once: true, amount: .08 }} transition={{ opacity: { duration: reduced ? 0 : .22, delay: reduced ? 0 : Math.min(index, 5) * .055 }, y: { duration: reduced ? 0 : .5, delay: reduced ? 0 : Math.min(index, 5) * .055 }, layout: { type: 'spring', stiffness: 240, damping: 30 } }}>
          <FormulaCard operation={operation} compareMode={false} onVisualize={language => onVisualize(operation, language)} onCompare={(language, origin) => onCompare(operation, language, origin)} />
        </motion.div>)}</AnimatePresence>
      </motion.div>
      {filtered.length === 0 && <div className="fh-empty-state">{search.trim() && queryMatchCount === 0
        ? <AIEmptyState onGenerate={onGenerate} onReview={() => document.getElementById('formula-search')?.focus()} />
        : <><h3>{t("Nenhum resultado nesta categoria.")}</h3><p>{t("Remova o filtro para explorar as fórmulas disponíveis.")}</p><button className="fh-outline-button" onClick={() => setActiveCategory(null)}>{t("Remover categoria")}</button></>}
      </div>}
      {totalPages > 1 && <nav className="fh-pagination" aria-label={t("Paginação de fórmulas")}>
        <button disabled={currentPage <= 1} onClick={() => onChangePage(currentPage - 1)} aria-label={t("Página anterior")}><ArrowLeft size={17} /></button>
        {paginationItems.map((item, index) => item === 'ellipsis' ? <span key={`ellipsis-${index}`} aria-hidden="true">…</span> : <button key={item} aria-current={item === currentPage ? 'page' : undefined} aria-label={t("Ir para a página {0}", item)} onClick={() => onChangePage(item)}>{item}</button>)}
        <button disabled={currentPage >= totalPages} onClick={() => onChangePage(currentPage + 1)} aria-label={t("Próxima página")}><ArrowRight size={17} /></button>
      </nav>}
    </div>
  </section>;
}
