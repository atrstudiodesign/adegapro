import { describe,expect,test } from 'bun:test';
import {readFileSync} from 'node:fs';
const read=(path:string)=>readFileSync(path,'utf8');
describe('public landing transparency',()=>{
 test('actual resources and pending partners are presented without promises',()=>{
  const source=read('src/components/auth/SaasAccessScreen.tsx');
  for(const title of ['Etiquetas de produtos','Catálogo online por link','Orçamentos comerciais','Pedidos preliminares','TecnoSign','Stone Connect','Tefway','YZY','Não homologado']) expect(source).toContain(title);
  expect(source).toContain('sem checkout');
  expect(source).toContain('/documentos-legais?doc=');
  expect(read('public/politica-comercial.html')).toContain('sem integração homologada');
 });
 test('full legal consultation before consent and direct public route',()=>{
  const center=read('src/components/legal/LegalCenter.tsx');
  expect(center).toContain("appMode==='DEMO'&&!publicAccess");
  expect(center).toContain('doc.sections.map');
  expect(center).toContain('não altera o texto ou a versão dos documentos aceitos');
  expect(read('src/components/legal/LegalConsentGate.tsx')).toContain('publicAccess');
  expect(read('src/components/legal/PublicLegalPage.tsx')).toContain("key!=='sales_partner_policy'");
  expect(read('src/main.tsx')).toContain("window.location.pathname === '/documentos-legais' ? <PublicLegalPage/>");
  expect(read('src/seo/pageMetadata.mjs')).toContain('/documentos-legais');
 });
});