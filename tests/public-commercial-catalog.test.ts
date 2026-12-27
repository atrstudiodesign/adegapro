import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
import {pageMetadata, structuredPageData, INDEXABLE_PATHS} from '../src/seo/pageMetadata.mjs';
test('public catalog link uses a fragment, no crawl/index or customer tracking',()=>{
 expect(pageMetadata('/catalogo').robots).toBe('noindex, nofollow');expect(structuredPageData('/catalogo')).toBeNull();
 expect(INDEXABLE_PATHS).not.toContain('/catalogo');
 const component=readFileSync('src/components/products/PublicCatalogPage.tsx','utf8');
 expect(component).toContain('location.hash.slice(1)');expect(component).not.toContain('trackPublic');
 const main=readFileSync('src/main.tsx','utf8');expect(main).toContain("window.location.pathname !== '/catalogo'");expect(main).toContain("window.location.pathname !== '/documentos-legais'");expect(main).toContain('registerSW');
 const config=JSON.parse(readFileSync('vercel.json','utf8'));expect(config.rewrites.find((x:any)=>x.source==='/catalogo').destination).toBe('/seo-pages/catalogo.html');
 const headers=config.headers.find((x:any)=>x.source==='/catalogo').headers;
 expect(headers.find((x:any)=>x.key==='Referrer-Policy').value).toBe('no-referrer');
 expect(headers.find((x:any)=>x.key==='Cache-Control').value).toBe('no-store');
});
