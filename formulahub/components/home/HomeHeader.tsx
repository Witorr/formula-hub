'use client';

import { useLocale } from '@/components/LocaleProvider';
import { locales, localeNames } from '@/lib/locales';
import Image from 'next/image';
import { useEffect, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Menu, Search, Sparkles, X } from 'lucide-react';

const subscribePlatform = () => () => {};
const getShortcut = () => /Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? '⌘ K' : 'Ctrl + K';
const serverShortcut = () => 'Ctrl + K';
const subscribeScroll = (callback: () => void) => {
  window.addEventListener('scroll', callback, { passive: true });
  return () => window.removeEventListener('scroll', callback);
};
const getCompactHeader = () => window.scrollY > 80;
const serverCompactHeader = () => false;

type Props = {
  compareMode: boolean;
  onExplore: () => void;
  onCompare: () => void;
  onSearch: () => void;
  onGenerate: () => void;
};

export function Brand() {
  const { t } = useLocale();
  return <a className="fh-brand" href="#hero" aria-label={t("FormulaHub — Início")}>
    <span className="fh-brand-mark"><Image src="/assets/rebrand/formula-mark.svg" alt="" width={29} height={29} /></span>
    <span>Formula<span className="fh-brand-accent">Hub</span><span className="fh-brand-dot">.</span></span>
  </a>;
}

function LocaleSwitch() {
  const { t, locale, select } = useLocale();
  return <div className="fh-locales" role="group" aria-label={t('Idioma')}
    style={{ '--locale-index': locales.indexOf(locale) } as CSSProperties}>
    {locales.map(code => <button key={code} type="button" lang={code} aria-label={localeNames[code]}
      title={localeNames[code]} aria-pressed={locale === code} onClick={() => select(code)}>
      {code.toUpperCase()}
    </button>)}
  </div>;
}

export function HomeHeader({ compareMode, onExplore, onCompare, onSearch, onGenerate }: Props) {
  const { t } = useLocale();
  const [menuOpen, setMenuOpen] = useState(false);
  const shortcut = useSyncExternalStore(subscribePlatform, getShortcut, serverShortcut);
  const compact = useSyncExternalStore(subscribeScroll, getCompactHeader, serverCompactHeader);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);
  const action = (callback: () => void) => () => { setMenuOpen(false); callback(); };
  return <div className="fh-header-slot"><header className="fh-header" data-compact={compact}>
    <a className="fh-skip" href="#formulas">{t("Ir para as fórmulas")}</a>
    <Brand />
    <nav className="fh-desktop-nav" aria-label={t("Navegação principal")}>
      <a href="#hero">{t("Início")}</a>
      <button onClick={onExplore}>{t("Fórmulas")}</button>
      <button onClick={onCompare} aria-haspopup="dialog" aria-expanded={compareMode}>{t("Comparar")}</button>
      <button onClick={onGenerate}>{t("Gerar IA")} <Sparkles size={13} aria-hidden="true" /></button>
    </nav>
    <div className="fh-header-tools"><LocaleSwitch />
    <button className="fh-header-search" onClick={onSearch} aria-keyshortcuts="Control+K Meta+K"><span>{t("Buscar")}</span><kbd>{shortcut}</kbd></button></div>
    <button className="fh-menu-toggle fh-icon-button" aria-label={menuOpen ? t("Fechar menu") : t("Abrir menu")} aria-expanded={menuOpen} aria-controls="fh-mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
    {menuOpen && <nav id="fh-mobile-menu" className="fh-mobile-menu" aria-label={t("Navegação móvel")}>
      <LocaleSwitch />
      <a href="#hero" onClick={() => setMenuOpen(false)}>{t("Início")}</a>
      <button onClick={action(onExplore)}>{t("Fórmulas")}</button>
      <button onClick={action(onCompare)} aria-haspopup="dialog" aria-expanded={compareMode}>{t("Comparar linguagens")}</button>
      <button onClick={action(onGenerate)}>{t("Gerar com IA")} <Sparkles size={15} /></button>
      <button onClick={action(onSearch)}><Search size={15} /> {t("Buscar fórmula")}</button>
    </nav>}
  </header></div>;
}
