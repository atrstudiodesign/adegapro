// Local presentation-only documents. No sale, payment, stock reservation or
// fiscal document is created. Only explicit, selected public product fields leave
// the application; there is no remote request or signed image URL in exports.
import type { Product } from '../types';
import { formatOperatingMoney, type OperatingCurrency } from '../i18n/marketMoney';

export type DocumentProduct = Pick<Product, 'id'|'name'|'sku'|'barcode'|'unit'|'salePrice'|'status'|'brand'|'packageSize'>;
export type Selection = {product: DocumentProduct; quantity: number};
export type CommercialDocumentKind = 'quote' | 'order';
const html = (value: unknown) => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
const R = L.map(x => x.replace(/./g, c => c==='0'?'1':'0'));

// Accept valid, supplied GTIN only. Never invent an EAN or modify identifiers.
export function encodeRetailBarcode(value: unknown): string | null {
  const input = String(value || '').trim();
  if (!/^\d{8}$|^\d{12}$|^\d{13}$/.test(input)) return null;
  const digits = [...input].map(Number);
  const check = (10 - digits.slice(0,-1).reverse().reduce((sum,d,i)=>sum+d*(i%2===0?3:1),0)%10)%10;
  if (check !== digits.at(-1)) return null;
  if (digits.length===8) return '101'+digits.slice(0,4).map(x=>L[x]).join('')+'01010'+digits.slice(4).map(x=>R[x]).join('')+'101';
  const d = digits.length===12 ? [0,...digits] : digits;
  return '101'+d.slice(1,7).map((x,i)=>(PARITY[d[0]][i]==='L'?L:G)[x]).join('')+'01010'+d.slice(7).map(x=>R[x]).join('')+'101';
}

export function barcodeSvg(value: string): string {
  const bits = encodeRetailBarcode(value);
  if (!bits) return '';
  // Preserve quiet zones (11 modules on each side) and aspect ratio.
  const bars = [...bits].map((bit,i)=>bit==='1'?'<rect x="'+(i+11)+'" y="0" width="1" height="70"/>':'').join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Código de barras '+html(value)+'" viewBox="0 0 '+(bits.length+22)+ ' 70" height="70" width="100%" preserveAspectRatio="xMidYMid meet" fill="#000">'+bars+'</svg>';
}

function validateProducts(products: DocumentProduct[]): DocumentProduct[] {
  return products.filter(p=>p.status==='ACTIVE' && p.name.trim() && Number.isFinite(p.salePrice) && p.salePrice>=0);
}
function documentShell(title: string, body: string, notes = '') {
 return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:; base-uri \'none\'; form-action \'none\'"/><title>'+html(title)+'</title><style>*{box-sizing:border-box}body{margin:24px;font:14px Arial,sans-serif;color:#171717;background:white}h1{font-size:23px;margin:0 0 8px}h2{font-size:16px}.muted{color:#555;font-size:12px}table{width:100%;border-collapse:collapse}th,td{text-align:left;border-bottom:1px solid #ddd;padding:9px;overflow-wrap:anywhere}.amount{text-align:right;white-space:nowrap}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.card{padding:14px;border:1px solid #ddd;border-radius:8px;break-inside:avoid}.labels{display:flex;flex-wrap:wrap;gap:2mm;align-content:flex-start}.label{width:50mm;height:42mm;border:1px dashed #aaa;text-align:center;padding:2mm;overflow:hidden;break-inside:avoid;display:flex;flex-direction:column;justify-content:center}.label h2{font-size:10px;margin:0;line-height:1.2;max-height:25px;overflow:hidden}.label strong{font-size:15px;display:block;margin:1px 0}.label small{font-size:9px;overflow-wrap:anywhere}.label svg{width:100%;height:23mm}.note{margin-top:18px;padding:12px;border:1px solid #ddd}.total{font-size:18px;font-weight:bold;text-align:right;margin:18px 0}@media print{body{margin:8mm}.label{border-color:transparent}.muted{color:#333}.note{break-inside:avoid}@page{size:auto;margin:5mm}}</style></head><body>'+body+(notes?'<p class="note muted">'+html(notes)+'</p>':'')+'</body></html>';
}

export function buildLabels(selection: Selection[], currency: OperatingCurrency): string {
 const valid = new Set(validateProducts(selection.map(s=>s.product)).map(p=>p.id));
 let count=0;
 const labels=selection.flatMap(({product:p,quantity:q})=>{
   if (!valid.has(p.id) || !Number.isInteger(q) || q<1 || q>100) throw new Error('Informe de 1 a 100 etiquetas por produto ativo.');
   count+=q;
   if(count>300)throw new Error('Limite de 300 etiquetas por lote de impressão.');
   const code=encodeRetailBarcode(p.barcode);
   const content='<article class="label"><h2>'+html(p.name)+'</h2><strong>'+html(formatOperatingMoney(p.salePrice,currency))+'</strong>'+(code?barcodeSvg(p.barcode):'')+'<small>'+html(code?p.barcode:(p.sku?'SKU '+p.sku:(p.barcode?'Código não validado: '+p.barcode:'Sem código cadastrado')))+'</small></article>';
   return Array(q).fill(content);
 });
 if(!labels.length)throw new Error('Selecione pelo menos um produto.');
 return documentShell('Etiquetas de produtos','<div class="labels">'+labels.join('')+'</div>');
}

export function buildCatalog(products: DocumentProduct[], currency: OperatingCurrency, storeName: string, issuedAt=new Date()): string {
 const cards=validateProducts(products).map(p=>'<article class="card"><h2>'+html(p.name)+'</h2><div class="muted">'+html([p.brand,p.packageSize,p.unit].filter(Boolean).join(' · '))+'</div><p><strong>'+html(formatOperatingMoney(p.salePrice,currency))+'</strong></p></article>');
 if(!cards.length)throw new Error('Selecione pelo menos um produto ativo.');
 return documentShell('Catálogo de produtos','<h1>'+html(storeName)+'</h1><p class="muted">Catálogo · '+html(issuedAt.toLocaleDateString('pt-BR'))+'</p><div class="grid">'+cards.join('')+'</div>','Valores da data de emissão; disponibilidade e preço sujeitos à confirmação no estabelecimento. Este arquivo não recebe pedidos online e não contém estoque, custo ou margem.');
}

export function lineTotal(p: DocumentProduct, quantity: number) {
 if(!Number.isFinite(quantity)||quantity<=0||quantity>10000||Math.abs(quantity*1000-Math.round(quantity*1000))>1e-6) throw new Error('Quantidade inválida (até três casas decimais).');
 if(!Number.isFinite(p.salePrice)||p.salePrice<0) throw new Error('Preço inválido.');
 return Math.round((Math.round(p.salePrice*100)/100*quantity+Number.EPSILON)*100);
}

export function buildCommercialDraft(kind: CommercialDocumentKind, selection: Selection[], currency: OperatingCurrency, storeName: string, reference: string, issuedAt=new Date(), saved?:{id:string;status:'DRAFT'|'CONFIRMED'|'CANCELLED'}): string {
 const valid = new Set(validateProducts(selection.map(s=>s.product)).map(p=>p.id));
 if(!selection.length)throw new Error('Selecione pelo menos um produto ativo.');
 const seen=new Set<string>();
 let cents=0;
 const lines=selection.map(({product:p,quantity:q})=>{
   if(!valid.has(p.id)||seen.has(p.id))throw new Error('Seleção de produtos inválida.');
   seen.add(p.id);
   const total=lineTotal(p,q);cents+=total;
   return '<tr><td>'+html(p.name)+' <small>('+html(p.unit)+')</small></td><td>'+html(q.toLocaleString('pt-BR'))+'</td><td class="amount">'+html(formatOperatingMoney(p.salePrice,currency))+'</td><td class="amount">'+html(formatOperatingMoney(total/100,currency))+'</td></tr>';
 });
 const label=kind==='quote'?'Orçamento comercial':'Pedido preliminar';
 return documentShell(label,'<h1>'+label+'</h1><p>'+html(storeName)+'</p><p class="muted">'+html(saved?(saved.status==='CONFIRMED'?'Aceite manual registrado':saved.status==='CANCELLED'?'Cancelado':'Rascunho registrado')+' · '+saved.id.slice(0,8):'Rascunho')+' · '+html(issuedAt.toLocaleDateString('pt-BR'))+(reference.trim()?' · Ref. '+html(reference.trim().slice(0,100)):'')+'</p><table><thead><tr><th>Produto</th><th>Qtd.</th><th class="amount">Unitário</th><th class="amount">Subtotal</th></tr></thead><tbody>'+lines.join('')+'</tbody></table><div class="total">Total proposto: '+html(formatOperatingMoney(cents/100,currency))+'</div>','Documento não fiscal. Não confirma venda, pagamento, reserva de estoque ou expedição. O operador deve confirmar disponibilidade e registrar a venda no PDV após aceite.');
}
