import { describe, expect, test } from 'bun:test';
import { buildCatalog, buildCommercialDraft, buildLabels, encodeRetailBarcode, lineTotal } from '../src/domain/commercialDocuments';
import {partnerChecklistText,partnerIntegrationRequirements,partnerReadiness} from '../src/domain/partnerReadiness';

const product={id:'p1',name:'<script>alert(1)</script>',sku:'SKU/001',barcode:'7891234567895',unit:'UN',salePrice:10.01,status:'ACTIVE' as const,brand:'A & B',packageSize:'600ml',costPrice:12345,margin:999,currentStock:67890,imageUrl:'https://private.invalid/token=secret'};
describe('documentos comerciais isolados',()=>{
 test('EAN8, EAN13 e UPC válidos; não inventa códigos',()=>{
  expect(encodeRetailBarcode('96385074')?.length).toBe(67);
  expect(encodeRetailBarcode('4006381333931')?.length).toBe(95);
  expect(encodeRetailBarcode('036000291452')).toBe(encodeRetailBarcode('0036000291452'));
  expect(encodeRetailBarcode('4006381333932')).toBeNull();
  expect(encodeRetailBarcode('SKU-123')).toBeNull();
 });
 test('catálogo HTML seguro e limitado a ativos; não compartilha internos',()=>{
  const doc=buildCatalog([product,{...product,id:'p2',name:'não vendido',status:'INACTIVE'}],'EUR','Loja & Filhos');
  expect(doc).toContain('&lt;script&gt;');expect(doc).not.toContain('<script>');
  expect(doc).not.toContain('não vendido');expect(doc).not.toContain('private.invalid');
  expect(doc).not.toContain('12345');expect(doc).not.toContain('67890');expect(doc).toContain('€');
  expect(doc).toContain("default-src 'none'");
 });
 test('etiquetas válidas, limites, fallback textual',()=>{
  const doc=buildLabels([{product:{...product,barcode:'4006381333931'},quantity:2}],'BRL');
  expect(doc.match(/class="label"/g)?.length).toBe(2);
  expect(doc.match(/<svg/g)?.length).toBe(2);
  expect(buildLabels([{product:{...product,barcode:'123'},quantity:1}],'BRL')).not.toContain('<svg');
  expect(()=>buildLabels([{product,quantity:0}],'BRL')).toThrow();
  expect(()=>buildLabels([{product,quantity:101}],'BRL')).toThrow();
  expect(()=>buildLabels([{product,quantity:100},{product,quantity:100},{product,quantity:100},{product,quantity:1}],'BRL')).toThrow();
 });
 test('rascunhos não fiscais com cálculo consistente e seleção restrita',()=>{
  expect(lineTotal(product,1.125)).toBe(1126);
  expect(()=>lineTotal(product,1.0001)).toThrow();
  expect(()=>lineTotal(product,NaN)).toThrow();
  const doc=buildCommercialDraft('order',[{product,quantity:3}],'BRL','Loja','x<script>');
  expect(doc).toContain('30,03');expect(doc).toContain('não fiscal');expect(doc).toContain('Pedido preliminar');
  expect(doc).not.toContain('<script>');
  expect(()=>buildCommercialDraft('quote',[{product,quantity:1},{product,quantity:1}],'BRL','Loja','')).toThrow();
 });
 test('nenhum parceiro pode ser chamado ativo pelo checklist',()=>{
  expect(partnerIntegrationRequirements).toHaveLength(4);
  for(const provider of partnerIntegrationRequirements){
   expect(partnerReadiness(provider.id)?.enabled).toBe(false);
   expect(partnerReadiness(provider.id)?.status).toBe('HOMOLOGATION_REQUIRED');
   expect(partnerChecklistText(provider.id,[0,1,2,3])).toContain('NÃO HOMOLOGADO');
  }
 });
});
