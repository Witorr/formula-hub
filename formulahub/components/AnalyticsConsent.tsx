'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale } from '@/components/LocaleProvider';
import { createAnalytics, readAnalyticsConsent, saveAnalyticsConsent, type AnalyticsConsent as Consent } from '@/lib/analytics';

const copy = {
  pt: {
    title: 'Medição de acesso',
    description: 'Com sua permissão, usamos cookies do Google Analytics para entender visitas, origem do tráfego e uso das páginas. A medição é opcional. Sua escolha será lembrada por 180 dias.',
    accept: 'Aceitar medição', reject: 'Recusar medição',
  },
  en: {
    title: 'Website analytics',
    description: 'With your permission, we use Google Analytics cookies to understand visits, traffic sources and page usage. Analytics is optional. Your choice will be remembered for 180 days.',
    accept: 'Accept analytics', reject: 'Reject analytics',
  },
  fr: {
    title: 'Mesure des visites',
    description: 'Avec votre accord, nous utilisons les cookies Google Analytics pour comprendre les visites, les sources de trafic et l’utilisation des pages. La mesure est facultative. Votre choix sera conservé pendant 180 jours.',
    accept: 'Accepter la mesure', reject: 'Refuser la mesure',
  },
  es: {
    title: 'Medición de visitas',
    description: 'Con tu permiso, usamos cookies de Google Analytics para entender las visitas, el origen del tráfico y el uso de las páginas. La medición es opcional. Tu elección se recordará durante 180 días.',
    accept: 'Aceptar medición', reject: 'Rechazar medición',
  },
};

export function AnalyticsConsent({ measurementId }: { measurementId: string }) {
  const { locale } = useLocale();
  const text = copy[locale];
  const pathname = usePathname();
  const analytics = useRef<ReturnType<typeof createAnalytics> | null>(null);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    analytics.current ??= createAnalytics(measurementId);
    setConsent(readAnalyticsConsent());
    setReady(true);
  }, [measurementId]);

  useEffect(() => {
    if (consent === 'granted') analytics.current?.pageView(pathname);
  }, [consent, pathname]);

  function choose(value: Consent) {
    saveAnalyticsConsent(value);
    setConsent(value);
  }

  if (!ready || consent) return null;
  return (
    <section id="fh-analytics-preferences" className="fh-consent" aria-label={text.title}>
      <strong>{text.title}</strong>
      <p>{text.description} <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy</a></p>
      <div>
        <button onClick={() => choose('granted')}>{text.accept}</button>
        <button onClick={() => choose('denied')}>{text.reject}</button>
      </div>
    </section>
  );
}
