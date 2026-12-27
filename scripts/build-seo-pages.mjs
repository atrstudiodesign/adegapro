import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { INDEXABLE_PATHS, PUBLIC_ALIASES, PUBLIC_PAGE_HEADINGS, SITE_ORIGIN, pageMetadata, structuredPageData } from '../src/seo/pageMetadata.mjs';
export function renderPageMetadata(html, path) {
 const metadata = pageMetadata(path);
 const escape = (value) => String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 html = html.replace(/<title>[^<]*<\/title>/, `<title>${escape(metadata.title)}</title>`);
 html = html.replace(/\s*<meta\s+(?:name="(?:description|robots)"|property="(?:og:title|og:description|og:url)")[^>]*>/g,'');
 html = html.replace(/\s*<link\s+rel="canonical"[^>]*>/g,'');
 const tags = [`<meta name="description" content="${escape(metadata.description)}" />`,`<meta name="robots" content="${escape(metadata.robots)}" />`,`<meta property="og:title" content="${escape(metadata.title)}" />`,`<meta property="og:description" content="${escape(metadata.description)}" />`];
 if (metadata.canonical) tags.push(`<link rel="canonical" href="${metadata.canonical}" />`,`<meta property="og:url" content="${metadata.canonical}" />`);
 const schema = structuredPageData(path);
 if (schema) tags.push(`<script id="adega-page-schema" type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>`);
 const canonicalPath = metadata.canonical?.slice(SITE_ORIGIN.length);
 const heading = canonicalPath && PUBLIC_PAGE_HEADINGS[canonicalPath];
 if (heading) {
  const links = path === '/promocao' ? [['/', 'Conhecer o Adega Pro'], ['/politica-fidelidade-indicacoes', 'Fidelidade e indicações']]
   : path === '/politica-fidelidade-indicacoes' ? [['/', 'Conhecer o Adega Pro'], ['/promocao', 'Consultar promoção']]
   : [['/promocao', 'Consultar promoção'], ['/politica-fidelidade-indicacoes', 'Fidelidade e indicações']];
  html = html.replace('<div id="root"></div>', `<div id="root"><main class="mx-auto max-w-4xl px-5 py-10"><h1 class="mb-4 text-3xl font-bold">${escape(heading)}</h1><p>${escape(metadata.description)}</p><nav aria-label="Páginas do Adega Pro"><ul>${links.map(([href, label]) => `<li><a href="${href}">${label}</a></li>`).join('')}</ul></nav></main></div>`);
 }
 return html.replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
}
export async function buildSeoPages() {
 const base = await readFile('dist/index.html','utf8');
 await writeFile('dist/index.html',renderPageMetadata(base,'/'));
 await mkdir('dist/seo-pages',{recursive:true});
 for (const path of [...INDEXABLE_PATHS.filter(p=>p!=='/'), ...PUBLIC_ALIASES, '/atr-control','/entrar','/cadastro','/vendedor','/vendedor/cadastro','/recuperar-pin','/comprovante','/catalogo','/documentos-legais']) {
  await writeFile(`dist/seo-pages/${path.slice(1).replaceAll('/','-')}.html`,renderPageMetadata(base,path));
 }
 console.log('SEO: canonical e metadados gerados no HTML inicial de cada rota.');
}
if (process.argv[1]?.endsWith('build-seo-pages.mjs')) await buildSeoPages();
