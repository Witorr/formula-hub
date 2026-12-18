'use client';

import { useLocale } from '@/components/LocaleProvider';
import Image from 'next/image';
import { useRef } from 'react';
import { ArrowRight, ArrowUpRight, Search } from 'lucide-react';
import { useHeroClock } from './useHeroClock';

type Props = {
  search: string;
  setSearch: (value: string) => void;
  onScrollToFormulas: () => void;
  onCompare: () => void;
};

const words = [
  { word: 'Seu', icon: 'variable-x.webp' },
  { word: 'Meu', icon: 'square-root.webp' },
  { word: 'Nosso', icon: 'pi.webp' },
];

export function HeroSection({ search, setSearch, onScrollToFormulas, onCompare }: Props) {
  const { t } = useLocale();
  const ref = useRef<HTMLElement>(null);
  useHeroClock(ref);
  return <section id="hero" className="fh-hero" ref={ref} aria-labelledby="hero-title">
    <div className="fh-hero-background" aria-hidden="true">{words.map((_, i) => <div key={i} className="fh-hero-gradient" data-tone={i} />)}<div className="fh-grain" /></div>
    <div className="fh-content fh-hero-content">
      <p className="fh-eyebrow"><span /> {t("DIFERENTES LINGUAGENS. A MESMA LÓGICA.")}</p>
      <h1 id="hero-title" className="fh-headline">
        <span className="sr-only">{t("Seu glossário de fórmulas.")}</span>
        <span className="fh-headline-cycle" aria-hidden="true">{words.map(({ word, icon }, i) => <span key={word} className="fh-cycle-item" data-word={i}>
          <span className="fh-cycle-icon"><Image src={`/assets/rebrand/${icon}`} alt="" width={160} height={160} priority={i === 0} unoptimized /></span>
          <span className="fh-cycle-word">{t(word)}</span>
        </span>)}</span>
        <span className="fh-headline-fixed" aria-hidden="true">{t("glossário de fórmulas")}<span>.</span></span>
      </h1>
      <div className="fh-hero-bottom">
        <div className="fh-hero-tools">
          <form className="fh-hero-search" role="search" onSubmit={event => { event.preventDefault(); onScrollToFormulas(); }}>
            <label htmlFor="hero-search" className="sr-only">{t("Buscar fórmula, sintaxe ou operação")}</label>
            <Search size={18} aria-hidden="true" />
            <input id="hero-search" type="search" placeholder={t("Busque por PROCV, SOMASE, IF…")} value={search} onChange={event => setSearch(event.target.value)} />
            <button className="fh-button" type="submit">{t("Buscar")}<ArrowRight size={17} aria-hidden="true" /></button>
          </form>
          <div className="fh-hero-links"><button onClick={onScrollToFormulas}>{t("Explorar fórmulas")} <ArrowUpRight size={13} /></button><span aria-hidden="true">/</span><button onClick={onCompare}>{t("Comparar linguagens")}</button></div>
        </div>
        <div className="fh-hero-description"><p>{t("Uma fórmula. Novas possibilidades.")}<br />{t("Compare sintaxes e entenda cada etapa.")}</p><div className="fh-languages" aria-label={t("Linguagens disponíveis")}>{['Excel', 'DAX', 'Power Fx', 'SQL', 'Python'].map(language => <span key={language} data-language={language}>{language}</span>)}</div></div>
      </div>
    </div>
  </section>;
}
