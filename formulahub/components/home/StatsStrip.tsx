'use client';

import { ArrowUpRight, Play } from 'lucide-react';
import type { Operation } from '@/data/formulas';

export function StatsStrip({ operations, onExplore }: { operations: Operation[]; onExplore: () => void }) {
  const equivalents = operations.reduce((count, operation) => count + Object.values(operation.equivalents).filter(Boolean).length, 0);
  const languages = new Set(operations.flatMap(operation => Object.keys(operation.equivalents)));
  return <section className="fh-stats" aria-label="Recursos do FormulaHub"><div className="fh-content fh-stats-content">
    <div className="fh-strip-intro"><span className="fh-section-index">01 / CONECTE SEU CONHECIMENTO</span><p>A lógica conecta.<br /><span>Você vai além.</span></p></div>
    <div className="fh-stat"><strong>{operations.length}</strong><span>Fórmulas para explorar</span></div>
    <div className="fh-stat"><strong>{languages.size}</strong><span>Linguagens conectadas</span></div>
    <div className="fh-stat"><strong>{equivalents}</strong><span>Sintaxes equivalentes</span></div>
    <button className="fh-strip-action" onClick={onExplore}><span className="fh-play-circle"><Play size={12} fill="currentColor" /></span><span>Entenda na prática<small>Visualização passo a passo</small></span><ArrowUpRight size={15} /></button>
  </div></section>;
}
