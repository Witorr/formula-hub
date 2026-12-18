'use client';

import { useLocale } from '@/components/LocaleProvider';
import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Language, Operation } from '@/data/formulas';
import { copyCode } from '@/lib/clipboard';

export function CopyButton({ text }: { text: string }) {
  const { t } = useLocale();
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const copy = async () => {
    try { await copyCode(text); setStatus('copied'); }
    catch { setStatus('error'); }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus('idle'), 2200);
  };
  return <button className="fh-copy" onClick={copy} aria-label={status === 'error' ? t("Falha ao copiar. Selecione o código para copiar manualmente.") : t("Copiar exemplo")}>
    {status === 'copied' ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}<span aria-live="polite">{status === 'copied' ? t("Copiado") : status === 'error' ? t("Falha ao copiar") : t("Copiar")}</span>
  </button>;
}

export function LanguagePanel({ operation, language }: { operation: Operation; language: Language }) {
  const { t } = useLocale();
  const formula = operation.equivalents[language];
  if (!formula) return null;
  return <div className="fh-language-panel" data-language={language}>
    <div><p className="fh-code-label">{t("Sintaxe")}</p><code className="fh-syntax">{formula.syntax}</code></div>
    <p className="fh-context-description">{formula.description}</p>
    <div><div className="fh-example-label"><p className="fh-code-label">{t("Exemplo prático")}</p><CopyButton text={formula.example} /></div><pre className="fh-example"><code>{formula.example}</code></pre></div>
  </div>;
}
