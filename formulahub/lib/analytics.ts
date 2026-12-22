// Basic consent mode: this module only loads Google's tag after an explicit opt-in.
export const consentCookie = 'fhAnalyticsConsent';
export type AnalyticsConsent = 'granted' | 'denied';

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

export function analyticsEnabled(env: Record<string, string | undefined>) {
  return env.GOOGLE_ANALYTICS_ENABLED === 'true'
    && /^G-[A-Z0-9]+$/.test(env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? '')
    && env.NODE_ENV === 'production'
    && (!env.VERCEL_ENV || env.VERCEL_ENV === 'production');
}

export function readAnalyticsConsent(): AnalyticsConsent | null {
  const value = document.cookie.split('; ').find(item => item.startsWith(`${consentCookie}=`))?.split('=')[1];
  return value === 'granted' || value === 'denied' ? value : null;
}

export function saveAnalyticsConsent(value: AnalyticsConsent) {
  document.cookie = `${consentCookie}=${value}; Path=/; SameSite=Lax; Max-Age=15552000${location.protocol === 'https:' ? '; Secure' : ''}`;
}

export function createAnalytics(measurementId: string) {
  let started = false;
  let lastPage = '';
  const target = window as AnalyticsWindow;

  function pageView(pathname: string) {
    if (readAnalyticsConsent() !== 'granted') return;
    // Deliberately exclude query strings, fragments and free-form search terms.
    const page = new URL(pathname, location.origin);
    const pageLocation = `${location.origin}${page.pathname}`;
    if (lastPage === pageLocation) return;
    if (!started) {
      started = true;
      target.dataLayer = target.dataLayer || [];
      target.gtag = function () { target.dataLayer!.push(arguments); };
      target.gtag('consent', 'default', {
        analytics_storage: 'denied', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied',
      });
      target.gtag('consent', 'update', { analytics_storage: 'granted' });
      target.gtag('js', new Date());
      target.gtag('set', {
        page_location: pageLocation,
        page_referrer: safeReferrer(document.referrer),
      });
      target.gtag('config', measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_domain: 'none',
        cookie_flags: 'SameSite=Lax;Secure',
      });
      const script = document.createElement('script');
      script.id = 'fh-google-analytics';
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
      document.head.appendChild(script);
    }
    target.gtag?.('set', {
      page_location: pageLocation,
      page_referrer: lastPage || safeReferrer(document.referrer),
      page_title: document.title,
    });
    target.gtag?.('event', 'page_view', {
      send_to: measurementId, page_location: pageLocation,
      page_referrer: lastPage || safeReferrer(document.referrer), page_title: document.title,
    });
    lastPage = pageLocation;
  }

  function revoke() {
    // Disable collection immediately, including automatic events, then unload the tag.
    (window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = true;
    for (const item of document.cookie.split('; ')) {
      const name = item.split('=')[0];
      if (name === '_ga' || name.startsWith('_ga_')) {
        document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
      }
    }
    location.reload();
  }

  return { pageView, revoke };
}

function safeReferrer(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin + '/' : '';
  } catch { return ''; }
}
