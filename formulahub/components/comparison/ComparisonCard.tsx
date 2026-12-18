'use client';

import { useLocale } from '@/components/LocaleProvider';
import { forwardRef, useEffect, useId, useRef, type RefObject } from 'react';
import { AnimatePresence, motion, useAnimate, usePresence, useReducedMotion } from 'motion/react';
import { Play, X } from 'lucide-react';
import type { Language, Operation } from '@/data/formulas';
import type { LanguageTransition } from '@/lib/comparison';
import { visualizations } from '@/data/visualizations';
import { LanguagePanel } from '@/components/FormulaLanguagePanel';
import { LanguageIcon, LANGUAGE_LABELS } from './LanguageIcon';
import type { ComparisonMotion } from './useComparisonConnections';

type Props = {
  operation: Operation;
  language: Language;
  anchor: RefObject<HTMLDivElement | null>;
  delay: number;
  movement: ComparisonMotion;
  onSettled: (language: Language, transition: LanguageTransition) => void;
  onRemove: (language: Language) => void;
  onVisualize: (operation: Operation, language: Language) => void;
};

/** Layout projection belongs to the outer wrapper; explosion transforms to the shell. */
export const ComparisonCard = forwardRef<HTMLDivElement, Props>(function ComparisonCard({ operation, language, anchor, delay, movement, onSettled, onRemove, onVisualize }, ref) {
  const { t } = useLocale();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const [isPresent, safeToRemove] = usePresence();
  const reduced = useReducedMotion();
  const entryDelay = useRef(delay);
  const returning = useRef(false);
  const id = useId();
  const hasVisualization = !!(operation.visualization || visualizations[operation.id])?.steps.length;

  useEffect(() => {
    const shell = scope.current;
    const pill = anchor.current;
    if (!shell || !pill) return;
    let alive = true;
    const animationId = `card:${language}`;
    const resume = isPresent && returning.current;
    if (!isPresent) returning.current = true;
    const target = shell.parentElement!.getBoundingClientRect();
    const origin = pill.getBoundingClientRect();
    const x = origin.left + origin.width / 2 - target.left - target.width / 2;
    const y = origin.bottom - target.top;
    const contents = shell.querySelector<HTMLElement>('[data-compare-content]')!;
    shell.setAttribute('inert', '');
    movement.start(animationId);
    const wait = reduced || resume ? 0 : entryDelay.current;
    const controls = isPresent
      ? animate(shell, resume
        ? { x: 0, y: 0, scale: 1, opacity: 1 }
        : { x: [reduced ? 0 : x, 0], y: [reduced ? 0 : y, 0], scale: [reduced ? 1 : .16, 1], opacity: [0, 1] },
      { type: reduced ? 'tween' : 'spring', duration: reduced ? 0 : entryDelay.current >= .3 ? .58 : .46, bounce: .08, delay: wait })
      : animate(shell, { x: reduced ? 0 : x, y: reduced ? 0 : y, scale: reduced ? 1 : .12, opacity: 0 }, { duration: reduced ? 0 : .32, ease: [.4, 0, .6, 1] });
    const content = isPresent
      ? animate(contents, resume ? { opacity: 1 } : { opacity: [0, 1] }, { delay: reduced ? 0 : wait + .32, duration: reduced ? 0 : .2 })
      : animate(contents, { opacity: .25 }, { duration: reduced ? 0 : .12 });
    void (async () => {
      await Promise.all([controls, content]);
      if (!alive) return;
      if (isPresent) { returning.current = false; shell.removeAttribute('inert'); onSettled(language, 'adding'); }
      else { onSettled(language, 'removing'); safeToRemove?.(); }
      movement.end(animationId);
    })();
    return () => {
      alive = false; controls.stop(); content.stop();
      shell.getAnimations().forEach(animation => animation.cancel());
      contents.getAnimations().forEach(animation => animation.cancel());
      movement.end(animationId); movement.end(`layout:${language}`);
    };
  }, [isPresent, anchor, animate, scope, reduced, language, movement, onSettled, safeToRemove]);

  return <motion.div ref={ref} layout={reduced ? false : 'position'} className="fh-compare-position" onLayoutAnimationStart={() => movement.start(`layout:${language}`)} onLayoutAnimationComplete={() => movement.end(`layout:${language}`)} transition={{ layout: { type: 'spring', stiffness: 240, damping: 30 } }}>
    <div ref={scope} className="fh-compare-card" data-compare-shell data-language={language} style={{ opacity: 0, transformOrigin: '50% 0%' }}>
      <article data-compare-content style={{ opacity: 0 }} aria-labelledby={id}>
        <header className="fh-compare-card-heading"><div><h3 id={id}>{language}</h3><p>{t(operation.category)} · {LANGUAGE_LABELS[language]}</p></div></header>
        <AnimatePresence initial={false} mode="wait"><motion.div key={operation.id} initial={{ opacity: 0, y: reduced ? 0 : 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -4 }} transition={{ duration: reduced ? 0 : .14 }}>
          <LanguagePanel operation={operation} language={language} />
          {hasVisualization && <div className="fh-compare-card-actions"><button className="fh-button" onClick={() => onVisualize(operation, language)}><Play size={13} aria-hidden="true" />{t("Ver em ação")}</button></div>}
        </motion.div></AnimatePresence>
        <div className="fh-compare-signature"><span className="fh-compare-orb" aria-hidden="true"><LanguageIcon language={language} /></span><button className="fh-compare-remove" onClick={() => onRemove(language)} aria-label={t("Remover {0} da comparação", language)} title={t("Remover {0}", language)}><X size={12} aria-hidden="true" /></button></div>
      </article>
    </div>
  </motion.div>;
});
