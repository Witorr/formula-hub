'use client';

import { useLocale } from '@/components/LocaleProvider';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion, useAnimate, useReducedMotion } from 'motion/react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import Image from 'next/image';
import type { Language, Operation } from '@/data/formulas';
import { selectedImplementations, type ComparisonAction, type ComparisonState, type LanguageTransition } from '@/lib/comparison';
import { useDialogFocus } from '@/components/hooks/useDialogFocus';
import { ComparisonCard } from './ComparisonCard';
import { LanguageRail } from './LanguageRail';
import { useComparisonConnections } from './useComparisonConnections';

type Props = {
  operations: Operation[];
  state: ComparisonState;
  dispatch: (action: ComparisonAction) => void;
  suspended: boolean;
  onClose: () => void;
  onVisualize: (operation: Operation, language: Language) => void;
};

export function ComparisonWorkspace({ operations, state, dispatch, suspended, onClose, onVisualize }: Props) {
  const { t } = useLocale();
  const operation = operations.find(operation => operation.id === state.operationId) || operations[0];
  const [closing, setClosing] = useState(false);
  const closingRequested = useRef(false);
  const [opening, setOpening] = useState(true);
  const [folding, setFolding] = useState(false);
  const reduced = useReducedMotion();
  const dialog = useDialogFocus(true, suspended);
  const [anchor, animateAnchor] = useAnimate<HTMLDivElement>();
  const area = useRef<HTMLDivElement>(null);
  const railButtons = useRef<Partial<Record<Language, HTMLButtonElement>>>({});
  const { svg, motion: movement } = useComparisonConnections(area, anchor);
  const titleId = useId();
  const origin = useRef(state.origin);
  const active = operation ? selectedImplementations(state, operation) : [];
  const shown = state.expanded && !closing ? active : [];
  const available = operation ? Object.values(operation.equivalents).filter(Boolean).length : 0;

  useEffect(() => {
    const pill = anchor.current;
    if (!pill) return;
    const rect = pill.getBoundingClientRect();
    const from = origin.current;
    let alive = true;
    movement.start('anchor');
    const controls = animateAnchor(pill, {
      x: [reduced || !from ? 0 : from.left + from.width / 2 - rect.left - rect.width / 2, 0],
      y: [reduced ? 0 : from ? from.top - rect.top : -12, 0],
      scale: [reduced ? 1 : from ? Math.min(.9, Math.max(.55, from.height / rect.height)) : .96, 1],
      opacity: [0, 1],
    }, { duration: reduced ? 0 : .36, ease: [.22, 1, .36, 1], delay: reduced ? 0 : .08 });
    void controls.then(() => { if (alive) { setOpening(false); movement.end('anchor'); } });
    return () => { alive = false; controls.stop(); movement.end('anchor'); };
  }, [anchor, animateAnchor, reduced, movement]);

  const requestClose = useCallback(() => {
    if (suspended || closing) return;
    if (reduced || !area.current?.querySelector('[data-compare-shell]')) onClose();
    else { closingRequested.current = true; setClosing(true); }
  }, [suspended, closing, reduced, onClose]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !suspended) { event.preventDefault(); event.stopImmediatePropagation(); requestClose(); }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [requestClose, suspended]);
  const settled = useCallback((language: Language, transition: LanguageTransition) => dispatch({ type: 'settled', language, transition }), [dispatch]);
  const toggle = (language: Language) => {
    if (!operation?.equivalents[language]) return;
    setFolding(state.expanded && active.length === 1 && active.includes(language));
    dispatch({ type: 'toggle', language, available: true });
  };
  const toggleExpanded = () => {
    setFolding(state.expanded && !!area.current?.querySelector('[data-compare-shell]'));
    dispatch({ type: 'expand' });
  };
  const remove = (language: Language) => {
    toggle(language);
    railButtons.current[language]?.focus({ preventScroll: true });
  };

  return <motion.div className="fh-comparison-overlay" initial="hidden" animate="visible" exit="hidden" aria-hidden={suspended || undefined}>
    <motion.div className="fh-comparison-backdrop" variants={{ hidden: { opacity: 0, backdropFilter: 'blur(0px)' }, visible: { opacity: 1, backdropFilter: 'blur(8px)' } }} transition={{ duration: reduced ? 0 : .23 }} onClick={requestClose} aria-hidden="true" />
    <motion.div ref={dialog} role="dialog" aria-modal={suspended ? undefined : true} aria-labelledby={titleId} tabIndex={-1} inert={suspended || closing} layoutRoot className="fh-comparison-shell" variants={{ hidden: { opacity: 0 }, visible: { opacity: 1 } }} transition={{ duration: reduced ? 0 : .2 }}>
      <header className="fh-comparison-heading">
        <div className="fh-comparison-brand"><span><Image src="/assets/rebrand/formula-mark.svg" alt="" width={27} height={27} /></span><div><h2 id={titleId}>{t("Uma fórmula, múltiplas linguagens.")}</h2><p role="status" aria-live="polite">{active.length} {active.length === 1 ? t("linguagem em comparação") : t("linguagens em comparação")} · {available} {t("disponíveis")}</p></div></div>
        <div className="fh-comparison-actions"><button className="fh-outline-button" disabled={closing || !operation} aria-expanded={state.expanded} aria-controls="fh-comparison-cards" onClick={toggleExpanded}>{state.expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}{state.expanded ? t("Recolher") : t("Expandir")}</button><button data-dialog-autofocus className="fh-icon-button" onClick={requestClose} aria-label={t("Fechar comparação")} disabled={closing}><X size={19} /></button></div>
      </header>
      <motion.div className="fh-comparison-scroll" layoutScroll>
        {operation ? <div className="fh-comparison-body">
          <motion.div className="fh-comparison-sidebar" initial={{ opacity: 0, x: reduced ? 0 : -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: reduced ? 0 : .25, delay: reduced ? 0 : .2 }}><LanguageRail state={state} operation={operation} buttons={railButtons} onToggle={toggle} disabled={closing || suspended} /></motion.div>
          <div ref={area} className="fh-comparison-area">
            <motion.div ref={anchor} className="fh-comparison-anchor" style={{ opacity: 0 }} exit={{ opacity: 0, scale: reduced ? 1 : .9, y: reduced ? 0 : -8 }} transition={{ duration: reduced ? 0 : .18 }}>
              <div className="fh-comparison-root"><span aria-hidden="true">ƒ(x)</span><div><p>{t("OPERAÇÃO PRINCIPAL")}</p><strong>{operation.name}</strong></div></div>
              <label className="sr-only" htmlFor="fh-comparison-operation">{t("Selecionar outra operação para comparar")}</label><select id="fh-comparison-operation" value={operation.id} onChange={event => {
                const next = operations.find(item => item.id === event.target.value);
                setFolding(!!next && !selectedImplementations(state, next).length && !!area.current?.querySelector('[data-compare-shell]'));
                dispatch({ type: 'operation', id: event.target.value });
              }} disabled={closing}>{operations.map(operation => <option key={operation.id} value={operation.id}>{operation.name}</option>)}</select>
            </motion.div>
            {state.selected.some(language => !operation.equivalents[language]) && <p className="fh-comparison-unavailable" role="status">{t("Sem implementação nesta operação:")} {state.selected.filter(language => !operation.equivalents[language]).join(', ')}{t(". Sua seleção será retomada quando disponível.")}</p>}
            <svg ref={svg} className="fh-comparison-connections" aria-hidden="true" preserveAspectRatio="none" />
            <LayoutGroup id="formula-comparison"><div id="fh-comparison-cards" className="fh-comparison-cards" data-count={shown.length}>
              <AnimatePresence mode="popLayout" onExitComplete={() => { setFolding(false); if (closingRequested.current) onClose(); }}>
                {shown.map((language, index) => <ComparisonCard key={language} operation={operation} language={language} anchor={anchor} delay={opening ? .3 + index * .075 : state.pending[language] === 'adding' ? 0 : index * .06} movement={movement} onSettled={settled} onRemove={remove} onVisualize={onVisualize} />)}
              </AnimatePresence>
            </div></LayoutGroup>
            {!shown.length && !closing && !folding && <div className="fh-comparison-empty"><p>{state.expanded ? t("Selecione uma linguagem para desdobrar esta operação.") : t("A operação está recolhida. Suas linguagens continuam selecionadas.")}</p>{!state.expanded && <button className="fh-outline-button" onClick={toggleExpanded}>{t("Expandir linguagens")}</button>}</div>}
          </div>
        </div> : <div className="fh-comparison-empty">{t("Não há operações disponíveis para comparação.")}</div>}
      </motion.div>
      <p className="fh-comparison-footnote">{t("Diferentes linguagens. A mesma lógica.")}<span>{t("Selecione os ícones para adicionar ou remover implementações.")}</span></p>
    </motion.div>
  </motion.div>;
}
