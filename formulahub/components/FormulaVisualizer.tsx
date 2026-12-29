'use client';

import { useLocale } from '@/components/LocaleProvider';
import { useState, useEffect, useCallback, useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import { useDialogFocus } from './hooks/useDialogFocus';
import { Operation, Language } from '@/data/formulas';
import { visualizations, VizStep, OperationViz } from '@/data/visualizations';

// ─── Config por linguagem ────────────────────────────────────────────────────

const LANG_CONFIG: Record<Language, {
  label: string;
  headerBg: string;
  headerText: string;
  accentText: string;
  indicatorBg: string;
  playbackBg: string;
  highlightBg: string;
  highlightText: string;
  tabActive: string;
  tabBorder: string;
  windowDot: string;
  formulaPrefix: string;
}> = {
  Excel: {
    label: 'Microsoft Excel',
    headerBg: 'bg-[#1d6f42]',
    headerText: 'text-white',
    accentText: 'text-emerald-400',
    indicatorBg: 'bg-emerald-400',
    playbackBg: 'bg-emerald-500',
    highlightBg: 'bg-emerald-400/20',
    highlightText: 'text-emerald-200 font-semibold',
    tabActive: 'text-emerald-400 border-emerald-400',
    tabBorder: 'border-emerald-800',
    windowDot: 'bg-emerald-300',
    formulaPrefix: 'fx',
  },
  DAX: {
    label: 'Power BI · DAX',
    headerBg: 'bg-[#1a1a2e]',
    headerText: 'text-yellow-300',
    accentText: 'text-yellow-400',
    indicatorBg: 'bg-yellow-400',
    playbackBg: 'bg-yellow-500',
    highlightBg: 'bg-yellow-400/20',
    highlightText: 'text-yellow-200 font-semibold',
    tabActive: 'text-yellow-400 border-yellow-400',
    tabBorder: 'border-yellow-900',
    windowDot: 'bg-yellow-400',
    formulaPrefix: '[Medida]',
  },
  'Power Fx': {
    label: 'Power Apps · Power Fx',
    headerBg: 'bg-[#2d1b5e]',
    headerText: 'text-purple-200',
    accentText: 'text-purple-400',
    indicatorBg: 'bg-purple-400',
    playbackBg: 'bg-purple-500',
    highlightBg: 'bg-purple-400/20',
    highlightText: 'text-purple-200 font-semibold',
    tabActive: 'text-purple-400 border-purple-400',
    tabBorder: 'border-purple-900',
    windowDot: 'bg-purple-400',
    formulaPrefix: '=',
  },
  SQL: {
    label: 'SQL',
    headerBg: 'bg-[#0f1b2d]',
    headerText: 'text-blue-300',
    accentText: 'text-blue-400',
    indicatorBg: 'bg-blue-400',
    playbackBg: 'bg-blue-500',
    highlightBg: 'bg-blue-400/20',
    highlightText: 'text-blue-200 font-semibold',
    tabActive: 'text-blue-400 border-blue-400',
    tabBorder: 'border-blue-900',
    windowDot: 'bg-blue-400',
    formulaPrefix: 'SQL',
  },
  Python: {
    label: 'Python · Pandas',
    headerBg: 'bg-[#24170e]',
    headerText: 'text-orange-300',
    accentText: 'text-orange-400',
    indicatorBg: 'bg-orange-400',
    playbackBg: 'bg-orange-500',
    highlightBg: 'bg-orange-400/20',
    highlightText: 'text-orange-200 font-semibold',
    tabActive: 'text-orange-400 border-orange-400',
    tabBorder: 'border-orange-900',
    windowDot: 'bg-orange-400',
    formulaPrefix: '>>>',
  },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isCellActive(step: VizStep, rowIdx: number, colIdx: number): boolean {
  if (step.highlightRows?.includes(rowIdx)) return true;
  if (step.highlightCols?.includes(colIdx)) return true;
  if (step.highlightCells?.some(([r, c]) => r === rowIdx && c === colIdx)) return true;
  return false;
}

// ─── Scene: cena animada da tabela ───────────────────────────────────────────

function Scene({
  viz,
  stepIndex,
  language,
  formula,
}: {
  viz: OperationViz;
  stepIndex: number;
  language: Language;
  formula: string;
}) {
  const { t } = useLocale();
  const cfg = LANG_CONFIG[language];
  const step = viz.steps[stepIndex];
  const isExcel = language === 'Excel';

  return (
    <div className="flex flex-col h-full bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800">
      {/* Barra de título da "janela" */}
      <div className={`${cfg.headerBg} px-4 py-2.5 flex items-center gap-3 shrink-0`}>
        <div className="flex gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500/80" />
          <span className="w-3 h-3 rounded-full bg-yellow-500/80" />
          <span className={`w-3 h-3 rounded-full ${cfg.windowDot}/80`} />
        </div>
        <span className={`text-sm font-semibold ${cfg.headerText} tracking-wide`}>{cfg.label}</span>
      </div>

      {/* Barra de fórmula */}
      <div className="bg-zinc-900 border-b border-zinc-800 px-4 py-2 flex items-center gap-3 shrink-0">
        <span className={`text-sm font-mono font-bold ${cfg.accentText} opacity-70 shrink-0`}>
          {cfg.formulaPrefix}
        </span>
        <div className="w-px h-4 bg-zinc-700 shrink-0" />
        <code className={`text-sm font-mono ${cfg.accentText} whitespace-pre-wrap break-all`}>{formula}</code>
      </div>

      {/* Tabela */}
      <div className="flex-1 overflow-auto p-4">
        <table className="w-full text-sm border-collapse">
          {/* Letras de colunas (Excel) */}
          {isExcel && (
            <thead>
              <tr>
                <th className="w-8" />
                {viz.headers.map((_, i) => (
                  <th key={i} className="text-zinc-600 font-normal text-center pb-1 px-2">
                    {String.fromCharCode(65 + i)}
                  </th>
                ))}
              </tr>
            </thead>
          )}

          <tbody>
            {/* Header da tabela */}
            <tr>
              {isExcel && <td className="text-zinc-600 text-center pr-2 py-1.5 text-sm select-none">1</td>}
              {viz.headers.map((h, colIdx) => (
                <td
                  key={colIdx}
                  className={`
                    py-1.5 px-3 text-center font-semibold text-zinc-300
                    border border-zinc-700 bg-zinc-800
                    transition-all duration-400
                    ${step.highlightCols?.includes(colIdx) ? `${cfg.highlightBg} ${cfg.highlightText}` : ''}
                  `}
                >
                  {h}
                </td>
              ))}
            </tr>

            {/* Linhas de dados */}
            {viz.rows.map((row, rowIdx) => {
              const dimmed = step.dimRows?.includes(rowIdx);
              return (
                <tr
                  key={rowIdx}
                  style={{ transition: 'opacity 0.5s' }}
                  className={dimmed ? 'opacity-20' : 'opacity-100'}
                >
                  {isExcel && (
                    <td className="text-zinc-600 text-center pr-2 py-1.5 text-sm select-none">
                      {rowIdx + 2}
                    </td>
                  )}
                  {row.map((cell, colIdx) => {
                    const active = isCellActive(step, rowIdx, colIdx);
                    return (
                      <td
                        key={colIdx}
                        className={`
                          py-1.5 px-3 text-center font-mono border border-zinc-800
                          transition-all duration-500
                          ${active ? `${cfg.highlightBg} ${cfg.highlightText}` : 'text-zinc-400'}
                        `}
                      >
                        {cell}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Resultado */}
        <div
          className={`
            mt-4 px-4 py-3 rounded-lg border border-zinc-700 bg-zinc-900
            flex items-center gap-3
            transition-all duration-500
            ${step.resultValue !== undefined ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'}
          `}
          style={{ transition: 'opacity 0.5s, transform 0.5s' }}
        >
          <span className="text-zinc-500 text-sm shrink-0">{t("Resultado →")}</span>
          <span className={`font-mono font-bold text-sm ${cfg.accentText}`}>
            {step.resultValue}
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Painel direito: descrição do passo ──────────────────────────────────────

function StepPanel({
  viz,
  stepIndex,
  language,
  playing,
  onPlay,
  onPause,
  onStep,
}: {
  viz: OperationViz;
  stepIndex: number;
  language: Language;
  playing: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStep: (i: number) => void;
}) {
  const { t } = useLocale();
  const cfg = LANG_CONFIG[language];
  const step = viz.steps[stepIndex];
  const total = viz.steps.length;

  return (
    <div className="flex flex-col gap-5 p-5">
      {/* Passo atual */}
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className={`text-sm font-semibold px-2 py-0.5 rounded-full bg-zinc-800 shrink-0 ${cfg.accentText}`}>
            {t("Passo")} {stepIndex + 1} / {total}
          </span>
          <span className="text-sm font-semibold text-zinc-300 break-words">{step.label}</span>
        </div>
        <p
          key={stepIndex}
          className="text-base text-zinc-400 leading-relaxed break-words overflow-y-auto max-h-40"
          style={{ animation: 'fadeIn 0.4s ease' }}
        >
          {step.description}
        </p>
      </div>

      {/* Indicadores de passo + controles */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          {viz.steps.map((_, i) => (
            <button
              key={i}
              onClick={() => onStep(i)}
              aria-label={t("Ir para etapa {0}", i + 1)}
              aria-current={i === stepIndex ? 'step' : undefined}
              className={`
                h-1.5 rounded-full transition-all duration-300
                ${i === stepIndex ? `w-6 ${cfg.indicatorBg}` : 'w-1.5 bg-zinc-700 hover:bg-zinc-500'}
              `}
            />
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2 shrink-0">
          {/* Voltar */}
          <button
            onClick={() => onStep(Math.max(0, stepIndex - 1))}
            aria-label={t("Etapa anterior")}
            disabled={stepIndex === 0}
            className="w-7 h-7 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 flex items-center justify-center transition-colors"
          >
            <svg className="w-3.5 h-3.5 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          {/* Play / Pause */}
          <button
            onClick={playing ? onPause : onPlay}
            aria-label={playing ? t("Pausar demonstração") : t("Reproduzir demonstração")}
            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${cfg.playbackBg} hover:opacity-80`}
          >
            {playing ? (
              <svg className="w-3.5 h-3.5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>
          {/* Avançar */}
          <button
            onClick={() => onStep(Math.min(total - 1, stepIndex + 1))}
            aria-label={t("Próxima etapa")}
            disabled={stepIndex === total - 1}
            className="w-7 h-7 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 flex items-center justify-center transition-colors"
          >
            <svg className="w-3.5 h-3.5 text-zinc-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Separador */}
      <div className="h-px bg-zinc-800" />

      {/* Sobre a operação */}
      <div className="space-y-1">
        <p className="text-sm text-zinc-600 uppercase tracking-wider">{t("O que faz")}</p>
        <p className="text-base text-zinc-500 leading-relaxed break-words">
          {step.resultValue !== undefined
            ? t("Esta fórmula retorna o valor {0}.", step.resultValue)
            : t("Prossiga pelos passos para ver o resultado final.")}
        </p>
      </div>
    </div>
  );
}

// ─── Modal principal ──────────────────────────────────────────────────────────

interface FormulaVisualizerProps {
  operation: Operation;
  initialLanguage: Language;
  onClose: () => void;
}

export function FormulaVisualizer({ operation, initialLanguage, onClose }: FormulaVisualizerProps) {
  const { t } = useLocale();
  const [activeLang, setActiveLang] = useState<Language>(initialLanguage);
  const [stepIndex, setStepIndex] = useState(0);
  const [playbackRequested, setPlaying] = useState(true);
  const [explicitPlay, setExplicitPlay] = useState(false);
  const reduced = useReducedMotion();
  const playing = playbackRequested && (!reduced || explicitPlay);
  const dialogRef = useDialogFocus(true);
  const titleId = useId();
  const viz = operation.visualization || visualizations[operation.id];
  const languages = Object.keys(operation.equivalents) as Language[];
  const formula = operation.equivalents[activeLang]?.example ?? '';

  useEffect(() => {
    if (!playing || !viz?.steps.length) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      timer = setTimeout(() => {
        if (stepIndex >= viz.steps.length - 1) setPlaying(false);
        else setStepIndex(stepIndex + 1);
      }, 2200);
    };
    document.addEventListener('visibilitychange', schedule);
    schedule();
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', schedule); };
  }, [playing, viz, stepIndex]);

  const handleStep = useCallback((i: number) => {
    setStepIndex(i);
    setPlaying(false);
  }, []);

  const handlePlay = useCallback(() => {
    if (stepIndex >= (viz?.steps.length ?? 1) - 1) setStepIndex(0);
    setExplicitPlay(true);
    setPlaying(true);
  }, [stepIndex, viz]);

  // Fechar com Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  if (!viz?.steps.length) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-zinc-400 text-sm">
          {t("Visualização não disponível para esta fórmula.")}
          <button onClick={onClose} className="block mt-4 text-sm text-zinc-600 hover:text-zinc-400">{t("Fechar")}</button>
        </div>
      </div>
    );
  }

  return (
    <motion.div className="fh-visualizer-overlay fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .2 }}>
      <div className="absolute inset-0 bg-black/75 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <motion.div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="fh-visualizer-shell relative w-full max-w-5xl border rounded-[20px] overflow-hidden shadow-2xl flex flex-col" style={{ maxHeight: '90dvh' }} initial={{ y: reduced ? 0 : 18, scale: reduced ? 1 : .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: reduced ? 0 : 10, scale: reduced ? 1 : .99 }} transition={{ duration: reduced ? 0 : .25, ease: [.22, 1, .36, 1] }}>
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:px-6 border-b border-white/10 shrink-0">
          <div className="min-w-0 flex-1"><p className="text-sm text-violet-200/60">{t("Visualizador · FormulaHub")}</p><h2 id={titleId} className="text-base font-medium text-white mt-1">{operation.name}</h2></div>
          <button data-dialog-autofocus className="fh-icon-button text-violet-200 bg-white/5" onClick={onClose} aria-label={t("Fechar visualizador")}><X size={18} /></button>
          <div className="flex w-full sm:w-auto flex-wrap items-center gap-1 rounded-lg p-1 bg-white/5" role="group" aria-label={t("Linguagem da demonstração")}>
            {languages.map(language => <button key={language} aria-pressed={language === activeLang} onClick={() => { setActiveLang(language); setStepIndex(0); setExplicitPlay(false); setPlaying(true); }} className={`px-3 py-2 text-sm font-medium transition-colors ${language === activeLang ? `${LANG_CONFIG[language].accentText} bg-white/10` : 'text-violet-100/60 hover:text-white'}`}>{language}</button>)}
          </div>
        </div>
        <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-auto">
          <div className="flex-1 min-w-0 p-3 sm:p-4"><Scene viz={viz} stepIndex={stepIndex} language={activeLang} formula={formula} /></div>
          <div className="w-full md:w-72 shrink-0 border-t md:border-t-0 md:border-l border-white/10" aria-live={playing ? 'off' : 'polite'}><StepPanel viz={viz} stepIndex={stepIndex} language={activeLang} playing={playing} onPlay={handlePlay} onPause={() => setPlaying(false)} onStep={handleStep} /></div>
        </div>
      </motion.div>
    </motion.div>
  );
}
