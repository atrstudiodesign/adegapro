export const SITE_ORIGIN = 'https://adegapro.vercel.app';
export const INDEXABLE_PATHS = ['/', '/promocao', '/politica-fidelidade-indicacoes'];
export const PUBLIC_ALIASES = ['/inicio', '/recursos', '/produtos', '/integracoes', '/planos'];
const home = {
 title: 'Adega Pro | Sistema PDV e gestão para adegas',
 description: 'Controle vendas, caixa, estoque, clientes e financeiro no Adega Pro, sistema de gestão para adegas, conveniências e distribuidoras de bebidas.',
 canonical: SITE_ORIGIN + '/', robots: 'index, follow, max-image-preview:large'
};
export function pageMetadata(path) {
 if (path === '/' || path === '/index.html' || PUBLIC_ALIASES.includes(path)) return home;
 if (path === '/promocao') return {
  title: 'Promoção Adega Pro | Planos e condições de adesão',
  description: 'Consulte os planos, as condições da campanha e as regras de personalização do Adega Pro antes de fazer seu cadastro.',
  canonical: SITE_ORIGIN + path, robots: 'index, follow, max-image-preview:large'
 };
 if (path === '/politica-fidelidade-indicacoes') return {
  title: 'Política de fidelidade e indicações — ADEGA PRO',
  description: 'Consulte as condições de fidelidade, indicações, benefícios e aceite do ADEGA PRO.',
  canonical: SITE_ORIGIN + path, robots: 'index, follow'
 };
 if (path === '/documentos-legais') return {title:'Documentos legais e transparência — ADEGA PRO',description:'Termos, política de privacidade, assinaturas, cancelamento, licença e condições comerciais do Adega Pro.',canonical:null,robots:'noindex, nofollow'};
 if (path === '/catalogo') return {title:'Catálogo compartilhado — ADEGA PRO',description:'Catálogo comercial compartilhado por link.',canonical:null,robots:'noindex, nofollow'};
 return {title: 'Acesso ao ADEGA PRO', description: 'Área de acesso do ADEGA PRO.', canonical: null, robots: 'noindex, nofollow'};
}

export const PUBLIC_PAGE_HEADINGS = {
 '/': 'Sistema PDV e gestão para adegas',
 '/promocao': 'Mais controle. Menos custo para começar.',
 '/politica-fidelidade-indicacoes': 'Política de Fidelidade e Indicações',
};

export function structuredPageData(path) {
 const metadata = pageMetadata(path);
 if (!metadata.canonical) return null;
 if (metadata.canonical === SITE_ORIGIN + '/') return {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Adega Pro',
  url: metadata.canonical,
  description: metadata.description,
  applicationCategory: 'BusinessApplication',
  provider: { '@type': 'Organization', name: 'ATR Studio', url: 'https://atrstudio.com.br/' },
 };
 return {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: metadata.title,
  url: metadata.canonical,
  description: metadata.description,
  isPartOf: { '@type': 'WebSite', name: 'Adega Pro', url: SITE_ORIGIN + '/' },
 };
}
