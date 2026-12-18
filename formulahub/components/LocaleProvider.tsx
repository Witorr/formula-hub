'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { type Locale, pageInfo } from '@/lib/locales';
import { messages } from '@/lib/messages';

function translator(locale: Locale) {
  return (key: string, value?: string | number) => {
    const message = locale === 'pt' ? key : messages[key]?.[locale] ?? key;
    return value === undefined ? message : message.replace('{0}', () => String(value));
  };
}

const Context = createContext({ locale: 'pt' as Locale, t: translator('pt'), select: (_locale: Locale) => {} });
export const useLocale = () => useContext(Context);

export function LocaleProvider({ initial, children }: { initial: Locale; children: ReactNode }) {
  const [locale, setLocale] = useState(initial);
  function select(next: Locale) {
    setLocale(next);
    document.documentElement.lang = next === 'pt' ? 'pt-BR' : next;
    document.title = pageInfo[next].title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', pageInfo[next].description);
    document.cookie = 'fhLocale=' + next + '; Path=/; SameSite=Lax; Max-Age=31536000';
  }
  return <Context.Provider value={{ locale, select, t: translator(locale) }}>{children}</Context.Provider>;
}
