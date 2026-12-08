'use client';

import Image from 'next/image';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Menu, Search, Sparkles, X } from 'lucide-react';

const subscribePlatform = () => () => {};
const getShortcut = () => /Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? '⌘ K' : 'Ctrl + K';
const serverShortcut = () => 'Ctrl + K';

type Props = {
  compareMode: boolean;
  onExplore: () => void;
  onCompare: () => void;
  onSearch: () => void;
  onGenerate: () => void;
};

export function Brand() {
  return <a className="fh-brand" href="#hero" aria-label="FormulaHub — Início">
    <span className="fh-brand-mark"><Image src="/assets/rebrand/formula-mark.svg" alt="" width={29} height={29} /></span>
    <span>Formula<span className="fh-brand-accent">Hub</span><span className="fh-brand-dot">.</span></span>
  </a>;
}

export function HomeHeader({ compareMode, onExplore, onCompare, onSearch, onGenerate }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const shortcut = useSyncExternalStore(subscribePlatform, getShortcut, serverShortcut);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);
  const action = (callback: () => void) => () => { setMenuOpen(false); callback(); };
  return <header className="fh-header">
    <a className="fh-skip" href="#formulas">Ir para as fórmulas</a>
    <Brand />
    <nav className="fh-desktop-nav" aria-label="Navegação principal">
      <a href="#hero">Início</a>
      <button onClick={onExplore}>Fórmulas</button>
      <button onClick={onCompare} aria-haspopup="dialog" aria-expanded={compareMode}>Comparar</button>
      <button onClick={onGenerate}>Gerar IA <Sparkles size={13} aria-hidden="true" /></button>
    </nav>
    <button className="fh-header-search" onClick={onSearch} aria-keyshortcuts="Control+K Meta+K"><span>Buscar</span><kbd>{shortcut}</kbd></button>
    <button className="fh-menu-toggle fh-icon-button" aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'} aria-expanded={menuOpen} aria-controls="fh-mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
    {menuOpen && <nav id="fh-mobile-menu" className="fh-mobile-menu" aria-label="Navegação móvel">
      <a href="#hero" onClick={() => setMenuOpen(false)}>Início</a>
      <button onClick={action(onExplore)}>Fórmulas</button>
      <button onClick={action(onCompare)} aria-haspopup="dialog" aria-expanded={compareMode}>Comparar linguagens</button>
      <button onClick={action(onGenerate)}>Gerar com IA <Sparkles size={15} /></button>
      <button onClick={action(onSearch)}><Search size={15} /> Buscar fórmula</button>
    </nav>}
  </header>;
}
