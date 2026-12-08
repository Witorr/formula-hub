'use client';

import Image from 'next/image';
import { useRef } from 'react';
import { ArrowRight, ArrowUpRight, Search } from 'lucide-react';
import { useHeroClock } from './useHeroClock';

type Props = {
  search: string;
  setSearch: (value: string) => void;
  filteredCount: number;
  heroGenerating: boolean;
  heroGenerateError: string | null;
  onHeroGenerate: () => void;
  onScrollToFormulas: () => void;
  onCompare: () => void;
};

const words = [
  { word: 'Seu', icon: 'message.webp' },
  { word: 'Meu', icon: 'sparkle.webp' },
  { word: 'Nosso', icon: 'globe.webp' },
];

export function HeroSection({ search, setSearch, filteredCount, heroGenerating, heroGenerateError, onHeroGenerate, onScrollToFormulas, onCompare }: Props) {
  const ref = useRef<HTMLElement>(null);
  useHeroClock(ref);
  const noResults = search.trim().length > 0 && filteredCount === 0;
  return <section id="hero" className="fh-hero" ref={ref} aria-labelledby="hero-title">
    <div className="fh-hero-background" aria-hidden="true">{words.map((_, i) => <div key={i} className="fh-hero-gradient" data-tone={i} />)}<div className="fh-grain" /></div>
    <div className="fh-content fh-hero-content">
      <p className="fh-eyebrow"><span /> DIFERENTES LINGUAGENS. A MESMA LÓGICA.</p>
      <h1 id="hero-title" className="fh-headline">
        <span className="sr-only">Seu glossário de fórmulas.</span>
        <span className="fh-headline-cycle" aria-hidden="true">{words.map(({ word, icon }, i) => <span key={word} className="fh-cycle-item" data-word={i}>
          <span className="fh-cycle-icon"><Image src={`/assets/rebrand/${icon}`} alt="" width={160} height={160} priority={i === 0} /><span className="fh-icon-tint" style={{ maskImage: `url(/assets/rebrand/${icon})`, WebkitMaskImage: `url(/assets/rebrand/${icon})` }} /></span>
          <span className="fh-cycle-word">{word}</span>
        </span>)}</span>
        <span className="fh-headline-fixed" aria-hidden="true">glossário de fórmulas<span>.</span></span>
      </h1>
      <div className="fh-hero-bottom">
        <div className="fh-hero-tools">
          <form className="fh-hero-search" role="search" onSubmit={event => { event.preventDefault(); noResults ? onHeroGenerate() : onScrollToFormulas(); }}>
            <label htmlFor="hero-search" className="sr-only">Buscar fórmula, sintaxe ou operação</label>
            <Search size={18} aria-hidden="true" />
            <input id="hero-search" type="search" placeholder="Busque por PROCV, SOMASE, IF…" value={search} onChange={event => setSearch(event.target.value)} />
            <button className="fh-button" type="submit" disabled={heroGenerating}>{heroGenerating ? 'Gerando…' : noResults ? 'Gerar IA' : 'Buscar'}<ArrowRight size={17} aria-hidden="true" /></button>
          </form>
          {heroGenerateError && <p className="fh-error" role="alert">{heroGenerateError}</p>}
          <div className="fh-hero-links"><button onClick={onScrollToFormulas}>Explorar fórmulas <ArrowUpRight size={13} /></button><span aria-hidden="true">/</span><button onClick={onCompare}>Comparar linguagens</button></div>
        </div>
        <div className="fh-hero-description"><p>Uma fórmula. Novas possibilidades.<br />Compare sintaxes e entenda cada etapa.</p><div className="fh-languages" aria-label="Linguagens disponíveis">{['Excel', 'DAX', 'Power Fx', 'SQL', 'Python'].map(language => <span key={language} data-language={language}>{language}</span>)}</div></div>
      </div>
    </div>
  </section>;
}
