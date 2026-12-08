'use client';

import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, LoaderCircle, Search, Sparkles, X } from 'lucide-react';
import { useDialogFocus } from '@/components/hooks/useDialogFocus';
import type { Operation } from '@/data/formulas';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  search: string;
  setSearch: (value: string) => void;
  filtered: Operation[];
  spotlightGenerating: boolean;
  spotlightGenerateError: string | null;
  onSpotlightGenerate: () => void;
  onSelectFormula: (name: string) => void;
};

export function SpotlightSearch({ isOpen, onClose, search, setSearch, filtered, spotlightGenerating, spotlightGenerateError, onSpotlightGenerate, onSelectFormula }: Props) {
  const dialogRef = useDialogFocus(isOpen);
  const reduced = useReducedMotion();
  return <AnimatePresence>{isOpen && <motion.div className="fh-spotlight-overlay fixed inset-0 z-[100] flex items-start justify-center px-4 pt-[10dvh] sm:pt-[15dvh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .2 }}>
    <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
    <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Buscar fórmulas" tabIndex={-1} className="fh-spotlight-shell relative flex w-full max-w-3xl flex-col overflow-hidden rounded-[20px] border shadow-2xl" style={{ maxHeight: '75dvh' }} initial={{ y: reduced ? 0 : 12, scale: reduced ? 1 : .99 }} animate={{ y: 0, scale: 1 }} exit={{ y: reduced ? 0 : 6 }} onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); return; }
      const results = [...(dialogRef.current?.querySelectorAll<HTMLButtonElement>('[data-search-result]') || [])];
      const index = results.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : results.length - 1) : (index + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        results[next]?.focus();
      }
      if (event.key === 'Enter' && event.target instanceof HTMLInputElement && filtered[0]) { event.preventDefault(); onSelectFormula(filtered[0].name); }
    }}>
      <div className="flex items-center gap-3 border-b border-white/10 p-4 sm:px-6">
        <Search size={19} className="shrink-0 text-violet-300" aria-hidden="true" />
        <input data-dialog-autofocus aria-label="Buscar fórmula, sintaxe ou exemplo" type="search" placeholder="Busque por PROCV, SOMASE, IF…" value={search} onChange={event => setSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent py-2 text-sm text-white outline-none placeholder:text-violet-100/40 sm:text-base" />
        <button className="fh-icon-button text-violet-200/70 hover:text-white" onClick={onClose} aria-label="Fechar busca"><X size={18} /></button>
      </div>
      <div className="overflow-y-auto p-3" aria-label="Resultados da busca">
        <p className="px-3 py-2 text-xs text-violet-100/50" role="status">{filtered.length} {filtered.length === 1 ? 'fórmula encontrada' : 'fórmulas encontradas'}</p>
        {filtered.length ? filtered.map(operation => <button key={operation.id} data-search-result onClick={() => onSelectFormula(operation.name)} className="group flex w-full items-center gap-4 rounded-xl border border-transparent p-3 text-left transition-colors hover:border-violet-200/10 hover:bg-violet-200/5 focus:bg-violet-200/5">
          <div className="min-w-0 flex-1"><h3 className="text-sm font-medium text-violet-50">{operation.name}</h3><p className="mt-1 truncate text-xs text-violet-100/50">{operation.description}</p></div>
          <span className="hidden max-w-36 text-right text-[10px] text-violet-100/50 sm:block">{operation.category}</span><ArrowUpRight size={16} className="shrink-0 text-violet-300/60" aria-hidden="true" />
        </button>) : <div className="flex flex-col items-center gap-4 px-4 py-9 text-center"><p className="text-sm text-violet-100/70">Nenhuma fórmula encontrada. Experimente outro termo ou gere com IA.</p>{spotlightGenerateError && <p className="fh-error" role="alert">{spotlightGenerateError}</p>}<button className="fh-button" onClick={onSpotlightGenerate} disabled={spotlightGenerating || !search.trim()}>{spotlightGenerating ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />}{spotlightGenerating ? 'Gerando…' : 'Gerar com IA'}</button></div>}
      </div>
      <div className="border-t border-white/10 px-6 py-3 text-[10px] text-violet-100/50">↑ ↓ para navegar · Enter para selecionar · Esc para fechar</div>
    </motion.div>
  </motion.div>}</AnimatePresence>;
}
