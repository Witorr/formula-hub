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
import { FORMULAS_PER_PAGE } from '@/components/home/constants';

// ─── Tipos ───────────────────────────────────────────────────────────────────

type VizState = { operation: Operation; language: Language };

// ─── Helpers de mapeamento de operações do banco ─────────────────────────────

function mapDbOperation(dbOp: any): Operation {
  return {
    id: dbOp.id,
    name: dbOp.name,
    category: dbOp.category,
    description: dbOp.description,
    equivalents: dbOp.equivalents.reduce((acc: any, eq: any) => {
      acc[eq.language] = {
        language: eq.language,
        syntax: eq.syntax,
        description: eq.description,
        example: eq.example,
      };
      return acc;
    }, {}),
    visualization: dbOp.visualization,
  };
}

// ─── Componente principal ─────────────────────────────────────────────────────

export function HomeClient({ initialDynamicOperations }: { initialDynamicOperations: Operation[] }) {
  // ── Estado ──────────────────────────────────────────────────────────────────
  const [search, setSearchValue] = useState('');
  const [activeCategory, setActiveCategoryValue] = useState<string | null>(null);
  const [comparison, dispatchComparison] = useReducer(comparisonReducer, initialComparisonState);
  const [visualizerExiting, setVisualizerExiting] = useState(false);
  const compareTrigger = useRef<HTMLElement | null>(null);
  const [vizState, setVizState] = useState<VizState | null>(null);
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);
  const [dynamicOperations, setDynamicOperations] = useState<Operation[]>(initialDynamicOperations);
  const [spotlightGenerating, setSpotlightGenerating] = useState(false);
  const [spotlightGenerateError, setSpotlightGenerateError] = useState<string | null>(null);
  const [heroGenerating, setHeroGenerating] = useState(false);
  const [heroGenerateError, setHeroGenerateError] = useState<string | null>(null);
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
  const combinedOperations = useMemo(() => {
    const byName = new Map<string, Operation>();
    for (const op of [...operations, ...dynamicOperations]) {
      const key = op.name.toLowerCase();
      if (!byName.has(key)) byName.set(key, op);
    }
    return Array.from(byName.values());
  }, [dynamicOperations]);

  const allCategories = useMemo(() => {
    const seen = new Set<string>(categories);
    combinedOperations.forEach((op) => seen.add(op.category));
    return Array.from(seen);
  }, [combinedOperations]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return combinedOperations.filter((op) => {
      const matchesSearch =
        !q ||
        op.name.toLowerCase().includes(q) ||
        op.description.toLowerCase().includes(q) ||
        Object.values(op.equivalents).some(
          (e) => e.syntax.toLowerCase().includes(q) || e.example.toLowerCase().includes(q)
        );
      const matchesCategory = !activeCategory || op.category === activeCategory;
      return matchesSearch && matchesCategory;
    });
  }, [search, activeCategory, combinedOperations]);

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
        if (!vizState && !comparison.open) { setActiveCategory(null); setIsSpotlightOpen(true); }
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

  const fetchAndAddOperation = useCallback(async (query: string): Promise<void> => {
    const res = await fetch('/api/generate-operation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ searchQuery: query }),
    });
    const json = await res.json();
    if (!res.ok || json.error) throw new Error(json.error || 'Erro desconhecido');
    setDynamicOperations((prev) => [mapDbOperation(json.data), ...prev]);
    setCurrentPage(1);
  }, []);

  const handleHeroGenerate = useCallback(async () => {
    if (!search.trim() || heroGenerating) return;
    setHeroGenerating(true);
    setHeroGenerateError(null);
    try {
      await fetchAndAddOperation(search);
      setTimeout(() => formulasSectionRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }), 100);
    } catch (err: any) {
      setHeroGenerateError(err.message);
    } finally {
      setHeroGenerating(false);
    }
  }, [search, heroGenerating, fetchAndAddOperation]);

  const handleSpotlightGenerate = useCallback(async () => {
    if (!search.trim() || spotlightGenerating) return;
    setSpotlightGenerating(true);
    setSpotlightGenerateError(null);
    try {
      await fetchAndAddOperation(search);
      setIsSpotlightOpen(false);
      setTimeout(() => formulasSectionRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }), 100);
    } catch (err: any) {
      setSpotlightGenerateError(err.message);
    } finally {
      setSpotlightGenerating(false);
    }
  }, [search, spotlightGenerating, fetchAndAddOperation]);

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
        onSearch={() => { setActiveCategory(null); setIsSpotlightOpen(true); }}
        onGenerate={() => { setActiveCategory(null); setIsSpotlightOpen(true); }}
      />
      <main>
      <HeroSection
        search={search}
        setSearch={(value) => { setSearch(value); if (heroGenerateError) setHeroGenerateError(null); }}
        filteredCount={filtered.length}
        heroGenerating={heroGenerating}
        heroGenerateError={heroGenerateError}
        onHeroGenerate={handleHeroGenerate}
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
        onGenerate={(newOp) => { setDynamicOperations((prev) => [newOp, ...prev]); setCurrentPage(1); }}
      />

      </main>
      <footer className="fh-footer"><div className="fh-content"><Brand /><p>Feito de analistas para analistas.</p><small>© {new Date().getFullYear()} FormulaHub.</small></div></footer>

      </div>

      {/* ── Overlays ─────────────────────────────────────────────────────────── */}

      <AnimatePresence onExitComplete={() => { if (compareTrigger.current?.isConnected) compareTrigger.current.focus({ preventScroll: true }); }}>
        {comparison.open && <ComparisonWorkspace key="comparison" operations={combinedOperations} state={comparison} dispatch={dispatchComparison} suspended={!!vizState || visualizerExiting} onClose={closeComparison} onVisualize={visualize} />}
      </AnimatePresence>
      <AnimatePresence onExitComplete={() => setVisualizerExiting(false)}>
      {vizState && (
        <FormulaVisualizer
          key={vizState.operation.id}
          operation={vizState.operation}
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
        spotlightGenerating={spotlightGenerating}
        spotlightGenerateError={spotlightGenerateError}
        onSpotlightGenerate={handleSpotlightGenerate}
        onSelectFormula={handleSpotlightSelectFormula}
      />
    </div>
    </MotionConfig>
  );
}
