'use client';

/**
 * HomeClient.tsx — Orquestrador da página principal.
 *
 * Responsabilidade: gerenciar estado global da home e compor as seções.
 * Toda a lógica de UI detalhada vive nos módulos em ./home/.
 *
 * Seguindo o princípio da responsabilidade única (SRP) e o Zen do Python:
 *   "Simple is better than complex."
 *   "Readability counts."
 */

import { useLocale } from '@/components/LocaleProvider';
import { useState, useMemo, useEffect, useRef, useCallback, useReducer } from 'react';
import { operations, categories, Language, Operation } from '@/data/formulas';
import { ComparisonWorkspace } from '@/components/comparison/ComparisonWorkspace';
import { comparisonReducer, initialComparisonState, type ComparisonOrigin } from '@/lib/comparison';
import { FormulaVisualizer } from '@/components/FormulaVisualizer';
import { HeroSection } from '@/components/home/HeroSection';
import { HomeHeader, Brand } from '@/components/home/HomeHeader';
import { StatsStrip } from '@/components/home/StatsStrip';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { FormulasSection } from '@/components/home/FormulasSection';
import { SpotlightSearch } from '@/components/home/SpotlightSearch';
import type { GenerationState } from '@/components/AITranslator';
import { FORMULAS_PER_PAGE } from '@/components/home/constants';

// ─── Tipos ───────────────────────────────────────────────────────────────────

type VizState = { operation: Operation; language: Language };

import { localize, mapDbOperation, normalize, searchIndex } from '@/lib/catalog';

// ─── Componente principal ─────────────────────────────────────────────────────

export function HomeClient({ initialDynamicOperations }: { initialDynamicOperations: Operation[] }) {
  const { t, locale } = useLocale();
  const previousLocale = useRef(locale);
  useEffect(() => {
    if (previousLocale.current === locale) return;
    previousLocale.current = locale;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animations = Array.from(document.querySelectorAll('.fh-home main, .fh-footer'))
      .map(element => element.animate([{ opacity: 0.65 }, { opacity: 1 }], {
        duration: 220, easing: 'ease-out',
      }));
    return () => animations.forEach(animation => animation.cancel());
  }, [locale]);
  // ── Estado ──────────────────────────────────────────────────────────────────
  const [search, setSearchValue] = useState('');
  const [activeCategory, setActiveCategoryValue] = useState<string | null>(null);
  const [comparison, dispatchComparison] = useReducer(comparisonReducer, initialComparisonState);
  const [visualizerExiting, setVisualizerExiting] = useState(false);
  const compareTrigger = useRef<HTMLElement | null>(null);
  const [vizState, setVizState] = useState<VizState | null>(null);
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [dynamicOperations, setDynamicOperations] = useState<Operation[]>(initialDynamicOperations);
  const [catalogCursor, setCatalogCursor] = useState<string | null>(initialDynamicOperations.length === 100 ? initialDynamicOperations[99].id : null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState(false);
  const loadMoreCatalog = async () => {
    if (!catalogCursor || catalogLoading) return;
    setCatalogLoading(true);
    setCatalogError(false);
    try {
      // Keep original PT content and translation dictionaries for locale switches.
      const response = await fetch(`/api/operations?cursor=${encodeURIComponent(catalogCursor)}&locale=pt`);
      if (!response.ok) throw new Error();
      const page = await response.json();
      if (!page.success || !Array.isArray(page.data)) throw new Error();
      setDynamicOperations(previous => {
        const byId = new Map(previous.map(op => [op.id, op]));
        for (const op of page.data as Operation[]) if (!byId.has(op.id)) byId.set(op.id, op);
        return [...byId.values()];
      });
      setCatalogCursor(page.nextCursor);
    } catch { setCatalogError(true); }
    finally { setCatalogLoading(false); }
  };
  const [searchIntent, setSearchIntent] = useState<'search' | 'generate'>('search');
  const [generation, setGeneration] = useState<GenerationState>({ status: 'idle' });
  const generationLock = useRef(false);
  const [currentPage, setCurrentPage] = useState(1);

  const setSearch = useCallback((value: string) => {
    setSearchValue(value);
    setCurrentPage(1);
  }, []);
  const setActiveCategory = useCallback((value: string | null) => {
    setActiveCategoryValue(value);
    setCurrentPage(1);
  }, []);

  const formulasSectionRef = useRef<HTMLElement | null>(null);

  // ── Dados derivados (memoizados) ─────────────────────────────────────────────
  const originals = useMemo(() => {
    const byName = new Map<string, Operation>();
    for (const op of [...operations, ...dynamicOperations]) {
      const key = op.name.toLowerCase();
      if (!byName.has(key)) byName.set(key, op);
    }
    return Array.from(byName.values());
  }, [dynamicOperations]);

  const combinedOperations = useMemo(() => originals.map(op => localize(op, locale)), [originals, locale]);
  const index = useMemo(() => originals.map(searchIndex), [originals]);

  const allCategories = useMemo(() => {
    const seen = new Set<string>(categories);
    combinedOperations.forEach((op) => seen.add(op.category));
    return Array.from(seen);
  }, [combinedOperations]);

  const queryMatches = useMemo(() => {
    const q = normalize(search);
    return combinedOperations.filter((_, i) => !q || index[i].includes(q));
  }, [search, combinedOperations, index]);

  const filtered = useMemo(() => queryMatches.filter(op => !activeCategory || op.category === activeCategory), [queryMatches, activeCategory]);

  const totalPages = Math.ceil(filtered.length / FORMULAS_PER_PAGE);

  const paginatedOperations = useMemo(() => {
    const start = (currentPage - 1) * FORMULAS_PER_PAGE;
    return filtered.slice(start, start + FORMULAS_PER_PAGE);
  }, [currentPage, filtered]);

  const paginationItems = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
    const items: Array<number | 'ellipsis'> = [1];
    if (currentPage > 4) items.push('ellipsis');
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    for (let p = start; p <= end; p++) items.push(p);
    if (currentPage < totalPages - 3) items.push('ellipsis');
    items.push(totalPages);
    return items;
  }, [currentPage, totalPages]);

  // ── Efeitos ──────────────────────────────────────────────────────────────────

  // Atalho Ctrl+K / ESC para o Spotlight
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (!vizState && !comparison.open) { setActiveCategory(null); setSearchIntent('search'); setIsSpotlightOpen(true); }
      }
      if (e.key === 'Escape') setIsSpotlightOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [vizState, comparison.open, setActiveCategory]);

  // Both overlays use a single scroll lock, restored on unmount.
  useEffect(() => {
    if (!isSpotlightOpen && !vizState && !visualizerExiting && !comparison.open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [isSpotlightOpen, vizState, visualizerExiting, comparison.open]);

  // ── Callbacks ────────────────────────────────────────────────────────────────

  const scrollToFormulas = useCallback(() => {
    formulasSectionRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, []);

  const changePage = useCallback((page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
    formulasSectionRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  }, [totalPages]);

  const openGenerator = useCallback(() => {
    setSearchIntent('generate');
    setIsSpotlightOpen(true);
  }, []);

  const handleGenerate = useCallback(async () => {
    const query = search.trim();
    if (!query || generationLock.current) return;
    generationLock.current = true;
    setGeneration({ status: 'loading', query });
    try {
      const res = await fetch('/api/generate-operation', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ searchQuery: query, locale }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        const message = res.status === 429 ? 'Limite da IA atingido. Tente novamente em instantes.'
          : res.status === 504 ? 'A geração demorou demais. Tente novamente.'
          : [400, 422].includes(res.status) ? 'Revise sua busca e tente novamente.'
          : 'Não foi possível gerar a fórmula. Tente novamente.';
        setGeneration({ status: 'error', query, message });
        return;
      }
      const operation = mapDbOperation(json.data);
      setDynamicOperations(prev => [operation, ...prev.filter(op => op.id !== operation.id && op.name.toLowerCase() !== operation.name.toLowerCase())]);
      setCurrentPage(1);
      setGeneration({ status: 'success', query, operation, source: json.source });
    } catch {
      setGeneration({ status: 'error', query, message: 'Não foi possível gerar a fórmula. Tente novamente.' });
    } finally {
      generationLock.current = false;
    }
  }, [search, locale]);

  const handleSpotlightSelectFormula = useCallback((name: string) => {
    setSearch(name);
    setActiveCategory(null);
    setIsSpotlightOpen(false);
    scrollToFormulas();
  }, [scrollToFormulas, setSearch, setActiveCategory]);

  const openComparison = useCallback((operation?: Operation, language?: Language, origin?: ComparisonOrigin) => {
    const target = operation || combinedOperations.find(item => item.id === comparison.operationId) || filtered[0];
    if (!target) return;
    compareTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setIsSpotlightOpen(false);
    dispatchComparison({ type: 'open', operation: target, language, origin });
  }, [combinedOperations, comparison.operationId, filtered]);
  const closeComparison = useCallback(() => dispatchComparison({ type: 'close' }), []);
  const visualize = useCallback((operation: Operation, language: Language) => {
    setVisualizerExiting(false);
    setVizState({ operation, language });
  }, []);
  const closeVisualizer = useCallback(() => {
    setVisualizerExiting(true);
    setVizState(null);
  }, []);

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <MotionConfig reducedMotion="user">
    <div className="fh-home">

    <div inert={comparison.open || isSpotlightOpen || !!vizState || visualizerExiting}>
      <HomeHeader
        compareMode={comparison.open}
        onExplore={scrollToFormulas}
        onCompare={() => openComparison()}
        onSearch={() => { setActiveCategory(null); setSearchIntent('search'); setIsSpotlightOpen(true); }}
        onGenerate={openGenerator}
      />
      <main>
      <HeroSection
        search={search}
        setSearch={setSearch}
        onScrollToFormulas={scrollToFormulas}
        onCompare={() => openComparison()}
      />
      <StatsStrip operations={combinedOperations} onExplore={scrollToFormulas} />

      <FormulasSection
        sectionRef={formulasSectionRef}
        filtered={filtered}
        paginatedOperations={paginatedOperations}
        paginationItems={paginationItems}
        onCompare={openComparison}
        currentPage={currentPage}
        totalPages={totalPages}
        search={search}
        setSearch={setSearch}
        activeCategory={activeCategory}
        setActiveCategory={setActiveCategory}
        allCategories={allCategories}
        onChangePage={changePage}
        onVisualize={visualize}
        queryMatchCount={queryMatches.length}
        onGenerate={openGenerator}
      />

    {catalogCursor && <div role="status" style={{ padding: '1rem', textAlign: 'center' }}>
      <p>{t('Há mais fórmulas no catálogo. Carregue mais para incluí-las na busca e nos indicadores.')}</p>
      <button className="fh-outline-button" disabled={catalogLoading} onClick={loadMoreCatalog}>{t(catalogLoading ? 'Carregando…' : 'Carregar mais fórmulas')}</button>
      {catalogError && <p role="alert">{t('Não foi possível carregar. Tente novamente.')}</p>}
    </div>}
      </main>
      <footer className="fh-footer"><div className="fh-content"><Brand /><p>{t("Feito de analistas para analistas.")}</p><small>© {new Date().getFullYear()} FormulaHub.</small></div></footer>

      </div>

      {/* ── Overlays ─────────────────────────────────────────────────────────── */}

      <AnimatePresence onExitComplete={() => { if (compareTrigger.current?.isConnected) compareTrigger.current.focus({ preventScroll: true }); }}>
        {comparison.open && <ComparisonWorkspace key="comparison" operations={combinedOperations} state={comparison} dispatch={dispatchComparison} suspended={!!vizState || visualizerExiting} onClose={closeComparison} onVisualize={visualize} />}
      </AnimatePresence>
      <AnimatePresence onExitComplete={() => setVisualizerExiting(false)}>
      {vizState && (
        <FormulaVisualizer
          key={vizState.operation.id}
          operation={combinedOperations.find(op => op.id === vizState.operation.id) ?? vizState.operation}
          initialLanguage={vizState.language}
          onClose={closeVisualizer}
        />
      )}

      </AnimatePresence>
      <SpotlightSearch
        isOpen={isSpotlightOpen}
        onClose={() => setIsSpotlightOpen(false)}
        search={search}
        setSearch={setSearch}
        filtered={filtered}
        intent={searchIntent}
        setIntent={setSearchIntent}
        generation={generation.status === 'success' ? { ...generation, operation: localize(generation.operation, locale) } : generation}
        onGenerate={handleGenerate}
        onResetGeneration={() => setGeneration({ status: 'idle' })}
        activeCategory={activeCategory}
        setActiveCategory={setActiveCategory}
        allCategories={allCategories}
        queryMatchCount={queryMatches.length}
        onVisualize={(operation, language) => { setIsSpotlightOpen(false); visualize(operation, language); }}
        onCompare={(operation, language, origin) => openComparison(operation, language, origin)}
        onSelectFormula={handleSpotlightSelectFormula}
      />
    </div>
    </MotionConfig>
  );
}
