'use client';

import { LoaderCircle, Search, Sparkles, ArrowRight, Check } from 'lucide-react';
import type { Language, Operation } from '@/data/formulas';
import type { ComparisonOrigin } from '@/lib/comparison';
import { FormulaCard } from './FormulaCard';

export type GenerationState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'error'; query: string; message: string }
  | { status: 'success'; query: string; operation: Operation; source: 'database' | 'llm' };

export function AIEmptyState({ onGenerate, onReview }: { onGenerate: () => void; onReview: () => void }) {
  return <div className="fh-ai-empty">
    <span className="fh-ai-symbol" aria-hidden="true"><Sparkles size={24} /></span>
    <h3>Não encontrou a fórmula que buscava? Nossa IA pode lhe ajudar com isso</h3>
    <p>Descreva a operação que deseja realizar. Você pode informar a fórmula, os dados envolvidos e o resultado esperado.</p>
    <div className="fh-ai-actions"><button className="fh-button" onClick={onGenerate}><Sparkles size={15} aria-hidden="true" />Gerar com IA</button><button className="fh-outline-button" onClick={onReview}><Search size={15} aria-hidden="true" />Revisar busca</button></div>
  </div>;
}

/** Presentation only: all generation requests and results belong to HomeClient. */
export function AITranslator({ state, query, onGenerate, onReset, onSelect, onVisualize, onCompare }: {
  state: GenerationState;
  query: string;
  onGenerate: () => void;
  onReset: () => void;
  onSelect: (name: string) => void;
  onVisualize: (operation: Operation, language: Language) => void;
  onCompare: (operation: Operation, language: Language, origin: ComparisonOrigin) => void;
}) {
  if (state.status === 'success') return <div className="fh-ai-result">
    <div className="fh-ai-result-heading"><p role="status"><Check size={16} aria-hidden="true" />{state.source === 'database' ? 'Encontrada no catálogo' : 'Fórmula gerada com IA'}</p><button className="fh-ai-text-button" onClick={onReset}>Criar outra fórmula</button></div>
    <FormulaCard key={state.operation.id} operation={state.operation} compareMode={false} onVisualize={language => onVisualize(state.operation, language)} onCompare={(language, origin) => onCompare(state.operation, language, origin)} />
    <button className="fh-outline-button" onClick={() => onSelect(state.operation.name)}>Explorar no catálogo<ArrowRight size={15} aria-hidden="true" /></button>
  </div>;

  if (state.status === 'loading') return <div className="fh-ai-preparation" role="status" aria-live="polite">
    <span className="fh-ai-symbol fh-ai-working" aria-hidden="true"><LoaderCircle size={25} /></span>
    <p className="fh-section-index">DIFERENTES LINGUAGENS. A MESMA LÓGICA.</p>
    <h3>Preparando sua fórmula…</h3>
    <p>Consultando o catálogo e preparando as equivalências necessárias. Isso pode levar alguns instantes.</p>
    <span className="fh-ai-query">{state.query}</span>
    <small>Você pode fechar este painel e voltar para acompanhar o resultado.</small>
  </div>;

  return <div className="fh-ai-preparation">
    <span className="fh-ai-symbol" aria-hidden="true"><Sparkles size={24} /></span>
    <p className="fh-section-index">UMA IDEIA. NOVAS POSSIBILIDADES.</p>
    <h3>O que você quer resolver?</h3>
    <p>Escreva no campo acima a operação desejada, os dados envolvidos e o resultado esperado. Vamos preparar sintaxes, explicações e exemplos para as cinco linguagens do FormulaHub.</p>
    <div className="fh-languages" aria-label="Linguagens disponíveis">{['Excel', 'DAX', 'Power Fx', 'SQL', 'Python'].map(language => <span key={language} data-language={language}>{language}</span>)}</div>
    {state.status === 'error' && <div className="fh-ai-error" role="alert"><strong>Não foi possível concluir</strong><p>{state.message}</p></div>}
    <button className="fh-button" disabled={query.trim().length < 2 || query.trim().length > 100} onClick={onGenerate}><Sparkles size={15} aria-hidden="true" />{state.status === 'error' ? 'Tentar novamente' : 'Gerar com IA'}<ArrowRight size={16} aria-hidden="true" /></button>
    <small>Use de 2 a 100 caracteres. A geração só começa quando você confirmar.</small>
  </div>;
}
