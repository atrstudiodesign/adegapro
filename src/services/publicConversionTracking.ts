import { track } from '@vercel/analytics';
import { INDEXABLE_PATHS, PUBLIC_ALIASES, SITE_ORIGIN } from '../seo/pageMetadata.mjs';

const CONSENT_KEY = 'adega_pro_analytics_consent';
type Consent = 'granted' | 'denied';
type Conversion = 'contact_whatsapp' | 'contact_phone' | 'contact_email' | 'signup_success';
type TrackingContext = typeof window;
type AnalyticsEvent = { type: 'pageview' | 'event'; url: string };

function doNotTrack(context: TrackingContext) {
  const navigator = context.navigator as Navigator & { globalPrivacyControl?: boolean };
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
}

export function readAnalyticsConsent(context: TrackingContext = window): Consent | null {
  if (doNotTrack(context)) return 'denied';
  try {
    const stored = context.localStorage.getItem(CONSENT_KEY);
    return stored === 'granted' || stored === 'denied' ? stored : null;
  } catch { return null; }
}

export function setAnalyticsConsent(allowed: boolean, context: TrackingContext = window): Consent | null {
  try { context.localStorage.setItem(CONSENT_KEY, allowed && !doNotTrack(context) ? 'granted' : 'denied'); } catch { /* opt-in unavailable */ }
  return readAnalyticsConsent(context);
}

export function contactConversion(href: string): Conversion | null {
  try {
    const url = new URL(href);
    if (url.protocol === 'tel:') return 'contact_phone';
    if (url.protocol === 'mailto:') return 'contact_email';
    if (url.protocol === 'https:' && ['wa.me', 'api.whatsapp.com', 'web.whatsapp.com'].includes(url.hostname)) return 'contact_whatsapp';
  } catch { /* not an outbound contact URL */ }
  return null;
}

export function sendPublicConversion(name: Conversion, context: TrackingContext = window, send = track) {
  if (readAnalyticsConsent(context) !== 'granted') return;
  try { send(name); } catch { /* analytics must never block access or contact */ }
}

export function sanitizeAnalyticsEvent<T extends AnalyticsEvent>(event: T, context: TrackingContext = window): T | null {
  if (readAnalyticsConsent(context) !== 'granted') return null;
  try {
    const url = new URL(event.url, SITE_ORIGIN);
    const publicPage = [...INDEXABLE_PATHS, ...PUBLIC_ALIASES].includes(url.pathname);
    if (url.origin !== SITE_ORIGIN || (!publicPage && !(event.type === 'event' && url.pathname === '/cadastro'))) return null;
    return { ...event, url: SITE_ORIGIN + url.pathname };
  } catch { return null; }
}
