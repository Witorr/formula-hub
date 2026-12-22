'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale } from '@/components/LocaleProvider';
import { createAnalytics, readAnalyticsConsent, saveAnalyticsConsent, type AnalyticsConsent as Consent } from '@/lib/analytics';

const copy = {
  pt: {
    title: 'Medição de acesso',
    description: 'Com sua permissão, usamos cookies do Google Analytics para entender visitas, origem do tráfego e uso das páginas. A medição é opcional. Você pode mudar sua escolha a qualquer momento.',
    accept: 'Aceitar medição', reject: 'Recusar medição', settings: 'Preferências de privacidade', close: 'Fechar',
  },
  en: {
    title: 'Website analytics',
    description: 'With your permission, we use Google Analytics cookies to understand visits, traffic sources and page usage. Analytics is optional. You can change your choice at any time.',
    accept: 'Accept analytics', reject: 'Reject analytics', settings: 'Privacy preferences', close: 'Close',
  },
  fr: {
    title: 'Mesure des visites',
    description: 'Avec votre accord, nous utilisons les cookies Google Analytics pour comprendre les visites, les sources de trafic et l’utilisation des pages. La mesure est facultative. Vous pouvez modifier votre choix à tout moment.',
    accept: 'Accepter la mesure', reject: 'Refuser la mesure', settings: 'Préférences de confidentialité', close: 'Fermer',
  },
  es: {
    title: 'Medición de visitas',
    description: 'Con tu permiso, usamos cookies de Google Analytics para entender las visitas, el origen del tráfico y el uso de las páginas. La medición es opcional. Puedes cambiar tu elección en cualquier momento.',
    accept: 'Aceptar medición', reject: 'Rechazar medición', settings: 'Preferencias de privacidad', close: 'Cerrar',
  },
};

export function AnalyticsConsent({ measurementId }: { measurementId: string }) {
  const { locale } = useLocale();
  const text = copy[locale];
  const pathname = usePathname();
  const analytics = useRef<ReturnType<typeof createAnalytics> | null>(null);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    analytics.current ??= createAnalytics(measurementId);
    setConsent(readAnalyticsConsent());
    setReady(true);
  }, [measurementId]);

  useEffect(() => {
    if (consent === 'granted') analytics.current?.pageView(pathname);
  }, [consent, pathname]);

  function choose(value: Consent) {
    const previous = readAnalyticsConsent();
    saveAnalyticsConsent(value);
    setConsent(value);
    setOpen(false);
    if (value === 'denied' && previous === 'granted') analytics.current?.revoke();
  }

  if (!ready) return null;
  return (
    <>
      <button className="fh-privacy-settings" onClick={() => setOpen(true)} aria-expanded={open || !consent} aria-controls="fh-analytics-preferences">{text.settings}</button>
      {(open || !consent) && (
        <section id="fh-analytics-preferences" className="fh-consent" aria-label={text.title}>
          <strong>{text.title}</strong>
          <p>{text.description} <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy</a></p>
          <div>
            <button onClick={() => choose('granted')}>{text.accept}</button>
            <button onClick={() => choose('denied')}>{text.reject}</button>
            {consent && <button onClick={() => setOpen(false)}>{text.close}</button>}
          </div>
        </section>
      )}
    </>
  );
}
