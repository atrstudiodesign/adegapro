import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { renderPageMetadata } from './build-seo-pages.mjs';
import { INDEXABLE_PATHS, PUBLIC_ALIASES, SITE_ORIGIN } from '../src/seo/pageMetadata.mjs';
import { contactConversion, readAnalyticsConsent, sanitizeAnalyticsEvent, sendPublicConversion, setAnalyticsConsent } from '../src/services/publicConversionTracking';

const template = readFileSync('index.html', 'utf8');
describe('metadata no HTML inicial', () => {
  test('mantém título, descrição, canonical, H1 único e JSON-LD nas páginas públicas', () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const path of INDEXABLE_PATHS) {
      const html = renderPageMetadata(template, path);
      expect(html.match(/<h1\b/g)?.length).toBe(1);
      expect(html.match(/rel="canonical"/g)?.length).toBe(1);
      expect(html).toContain('href="' + SITE_ORIGIN + path + '"');
      const schema = html.match(/id="adega-page-schema" type="application\/ld\+json">([^<]*)<\/script>/);
      expect(JSON.parse(schema![1]).url).toBe(SITE_ORIGIN + path);
      titles.add(html.match(/<title>([^<]+)<\/title>/)![1]);
      descriptions.add(html.match(/name="description" content="([^"]+)"/)![1]);
    }
    expect(titles.size).toBe(INDEXABLE_PATHS.length);
    expect(descriptions.size).toBe(INDEXABLE_PATHS.length);
  });
  test('não indexa acesso, cadastros, comprovantes ou rotas internas; sitemap só inclui URLs canônicas', () => {
    const sitemap = readFileSync('public/sitemap.xml', 'utf8');
    expect([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])).toEqual(INDEXABLE_PATHS.map(path => SITE_ORIGIN + path));
    for (const path of ['/entrar', '/cadastro', '/vendedor', '/vendedor/cadastro', '/comprovante', '/comprovante/123', '/atr-control', '/app']) {
      const html = renderPageMetadata(template, path);
      expect(html).toContain('name="robots" content="noindex, nofollow"');
      expect(html).not.toContain('rel="canonical"');
      expect(html).not.toContain('adega-page-schema');
      expect(sitemap).not.toContain(SITE_ORIGIN + path);
    }
    for (const path of PUBLIC_ALIASES) expect(renderPageMetadata(template, path)).toContain('rel="canonical" href="' + SITE_ORIGIN + '/"');
  });
});

function browser(overrides = {}) {
  const storage = new Map<string, string>();
  return {
    navigator: overrides,
    localStorage: { getItem: (key: string) => storage.get(key), setItem: (key: string, value: string) => storage.set(key, value) }
  } as unknown as typeof window;
}

test('conversões opcionais e sem dados pessoais; revogação é imediata', () => {
  const client = browser();
  const seen: string[] = [];
  const capture = (name: string) => seen.push(name);
  expect(readAnalyticsConsent(client)).toBeNull();
  sendPublicConversion('signup_success', client, capture);
  expect(seen).toEqual([]);
  expect(setAnalyticsConsent(true, client)).toBe('granted');
  sendPublicConversion('signup_success', client, capture);
  expect(seen).toEqual(['signup_success']);
  expect(sanitizeAnalyticsEvent({ type: 'event', url: SITE_ORIGIN + '/cadastro?email=test@example.org#token' }, client)?.url).toBe(SITE_ORIGIN + '/cadastro');
  expect(sanitizeAnalyticsEvent({ type: 'pageview', url: SITE_ORIGIN + '/cadastro' }, client)).toBeNull();
  expect(sanitizeAnalyticsEvent({ type: 'event', url: SITE_ORIGIN + '/entrar?token=fixture' }, client)).toBeNull();
  setAnalyticsConsent(false, client);
  sendPublicConversion('contact_whatsapp', client, capture);
  expect(seen).toEqual(['signup_success']);
  expect(setAnalyticsConsent(true, browser({ globalPrivacyControl: true }))).toBe('denied');
});

test('classifica links de contato, não URLs parecidas nem cliques genéricos', () => {
  expect(contactConversion('https://wa.me/55?text=teste')).toBe('contact_whatsapp');
  expect(contactConversion('tel:+551100000000')).toBe('contact_phone');
  expect(contactConversion('mailto:teste@example.org')).toBe('contact_email');
  expect(contactConversion('https://wa.me.example.org/55')).toBeNull();
  expect(contactConversion('/cadastro')).toBeNull();
});
