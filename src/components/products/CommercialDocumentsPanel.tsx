import React, { useMemo, useRef, useState } from 'react';
import { Barcode, Download, FileText, Globe2, ShoppingBag, Printer } from 'lucide-react';
import type { Product } from '../../types';
import { useOperatingMoney } from '../../i18n/OperatingMoney';
import { CommercialRecordList, catalogLink } from './CommercialRecordList';
import { commercialPersistence } from '../../services/commercialPersistence';
import { adegaConfirm } from '../ui/AdegaDialog';
import { buildCatalog, buildCommercialDraft, buildLabels, encodeRetailBarcode, lineTotal } from '../../domain/commercialDocuments';

type Mode = 'labels'|'catalog'|'quote'|'order';
const modes = [
 {id:'labels',label:'Etiquetas',icon:Barcode},
 {id:'catalog',label:'Catálogo compartilhável',icon:Globe2},
 {id:'quote',label:'Orçamento',icon:FileText},
 {id:'order',label:'Pedido preliminar',icon:ShoppingBag}
] as const;
const button='rounded-xl border border-neutral-700 px-3 py-2 text-xs font-bold flex items-center gap-2 hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed';

function downloadDocument(content:string,filename:string) {
 const url=URL.createObjectURL(new Blob([content],{type:'text/html;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function printDocument(content:string) {
 const win=window.open('','_blank');
 if(!win)throw new Error('Janela de impressão bloqueada. Baixe o arquivo HTML e imprima pelo navegador.');
 win.opener=null;
 win.document.open();win.document.write(content);win.document.close();
 win.focus();win.setTimeout(()=>win.print(),150);
}

export function CommercialDocumentsPanel({products,storeName,disabled=false,production=false}:{products:Product[];storeName:string;disabled?:boolean;production?:boolean}){
 const {currency,formatMoney}=useOperatingMoney();
 const [mode,setMode]=useState<Mode>('labels');
 const [open,setOpen]=useState(false);
 const [selected,setSelected]=useState<Record<string,string>>({});
 const [reference,setReference]=useState('');
 const [query,setQuery]=useState('');
 const [feedback,setFeedback]=useState('');
 const [busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
 const [consent,setConsent]=useState(false),[published,setPublished]=useState('');
 const inFlight=useRef(false);
 const lastRequest=useRef<{signature:string;id:string}|null>(null);
 const requestId=(signature:string)=>{if(lastRequest.current?.signature!==signature)lastRequest.current={signature,id:crypto.randomUUID()};return lastRequest.current.id;};
 const active=useMemo(()=>products.filter(p=>p.status==='ACTIVE'&&p.name.trim()&&Number.isFinite(p.salePrice)&&p.salePrice>=0),[products]);
 const filtered=useMemo(()=>active.filter(p=>[p.name,p.sku,p.barcode].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR')))),[active,query]);
 const selections=active.filter(p=>selected[p.id]!==undefined).map(product=>({product,quantity:Number(selected[product.id])}));
 const total=mode==='quote'||mode==='order'?selections.reduce((sum,line)=>{try{return sum+lineTotal(line.product,line.quantity)}catch{return NaN}},0):0;
 const setChecked=(p:Product,checked:boolean)=>setSelected(previous=>{const next={...previous};if(checked)next[p.id]='1';else delete next[p.id];return next;});
 const onMode=(id:Mode)=>{setMode(id);setSelected({});setFeedback('');setReference('');setConsent(false);setPublished('');};
 const persist=async()=>{
  if(inFlight.current)return;
  setFeedback('');if(disabled||!production||!selections.length||selections.length>100)return setFeedback('Selecione de 1 a 100 produtos ativos.');
  inFlight.current=true;setBusy(true);
  try{
   if(mode==='catalog'){
    if(!consent)throw new Error('Confirme os dados que ficarão públicos.');
    if(!await adegaConfirm({title:'Publicar catálogo por link?',message:'Qualquer pessoa com o link verá o nome comercial da loja, nomes dos produtos escolhidos, marca, unidade e preço atuais. Link válido por 30 dias, revogável. Não haverá checkout.',confirmLabel:'Publicar link'}))return;
    const product_ids=selections.map(s=>s.product.id);
    const payload={product_ids,consent:true as const};
    const result=await commercialPersistence.publish({...payload,request_id:requestId(JSON.stringify(payload))});
    setPublished(catalogLink(result.token));setConsent(false);setFeedback('Catálogo publicado por link, sem pagamento.');
   }else if(mode==='quote'||mode==='order'){
    for(const s of selections)lineTotal(s.product,s.quantity);
    const payload={kind:(mode==='quote'?'QUOTE':'ORDER') as 'QUOTE'|'ORDER',reference,items:selections.map(s=>({product_id:s.product.id,quantity:s.quantity}))};
    const saved=await commercialPersistence.create({...payload,request_id:requestId(JSON.stringify(payload))});
    setFeedback('Rascunho registrado no banco: '+saved.id.slice(0,8)+' · '+formatMoney(Number(saved.total))+' (valor calculado pelo servidor).');
   }
   lastRequest.current=null;setRevision(v=>v+1);
  }catch(e){setFeedback(e instanceof Error?e.message:typeof (e as any)?.message==='string'?(e as any).message:'Operação não concluída. Verifique o acesso e tente novamente.');}
  finally{setBusy(false);inFlight.current=false;}
 };
 const deliver=(print:boolean)=>{
   setFeedback('');
   try{
    if(disabled||!storeName.trim())throw new Error('Confira a loja ativa e recarregue o catálogo.');
    const content=mode==='labels'?buildLabels(selections,currency):mode==='catalog'?buildCatalog(selections.map(x=>x.product),currency,storeName):buildCommercialDraft(mode,selections,currency,storeName,reference);
    if(print)printDocument(content);else downloadDocument(content,'adega-'+mode+'-'+new Date().toISOString().slice(0,10)+'.html');
    setFeedback(print?'Prévia aberta para impressão ou PDF.':'Arquivo gerado; compartilhe apenas com o destinatário pretendido.');
   }catch(e){setFeedback(e instanceof Error?e.message:'Não foi possível gerar o documento.');}
 };
 return <section className="rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4 space-y-4">
   <header className="flex items-start justify-between gap-3"><div><div className="text-[10px] text-amber-400 uppercase font-black tracking-wider">Ferramentas comerciais</div><h2 className="font-black text-white text-sm">Etiquetas, catálogo e pré-venda</h2><p className="text-xs text-neutral-400 mt-1">Use os dados dos produtos ativos, sem alterar estoque ou caixa.</p></div><button className={button} type="button" aria-expanded={open} onClick={()=>{setOpen(!open);setFeedback('')}}>{open?'Fechar':'Abrir ferramentas'}</button></header>
   {open&&<><div className="flex gap-2 flex-wrap">{modes.map(({id,label,icon:Icon})=><button type="button" key={id} className={button+(mode===id?' border-amber-500 text-amber-300 bg-amber-500/10':'')} aria-pressed={mode===id} onClick={()=>onMode(id)}><Icon size={15}/>{label}</button>)}</div>
    <p className="text-xs text-neutral-400">{mode==='labels'?'Etiqueta 50×42 mm com EAN-8/EAN-13 ou UPC-A válido. Sem código válido, imprime identificação textual.':mode==='catalog'?'Gere HTML compartilhável ou publique um link com consentimento explícito, sem custos, margens, estoque, imagens privadas ou checkout.':'Crie um documento de pré-venda para impressão ou PDF. Não reserva estoque nem registra pagamento; após aceite, finalize no PDV.'}</p>
    {mode!=='labels'&&mode!=='catalog'&&<label className="block text-xs text-neutral-300">Referência opcional (até 100 caracteres)<input maxLength={100} value={reference} onChange={e=>setReference(e.target.value)} className="block w-full bg-neutral-950 border border-neutral-700 rounded-lg p-2 mt-1" placeholder="Ex.: pedido de balcão"/></label>}
    <div className="flex flex-wrap gap-2 items-center"><input aria-label="Filtrar produtos das ferramentas" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar produto, SKU ou barras" className="flex-1 min-w-40 p-2 rounded-lg bg-neutral-950 border border-neutral-700 text-xs"/><button type="button" className={button} onClick={()=>setSelected(previous=>({...previous,...Object.fromEntries(filtered.slice(0,mode==='labels'?300:1000).map(p=>[p.id,previous[p.id]??'1']))}))}>Selecionar visíveis</button><button type="button" className={button} onClick={()=>setSelected({})}>Limpar seleção</button></div>
    <div className="max-h-72 overflow-y-auto divide-y divide-neutral-800 border border-neutral-800 rounded-xl">
     {filtered.length===0?<p className="p-3 text-xs text-neutral-400">Nenhum produto ativo com preço válido.</p>:filtered.slice(0,mode==='labels'?300:1000).map(p=><div key={p.id} className="flex items-center gap-3 p-2 text-xs"><input aria-label={'Selecionar '+p.name} type="checkbox" checked={selected[p.id]!==undefined} onChange={e=>setChecked(p,e.target.checked)}/><div className="flex-1 min-w-0"><div className="font-bold break-words">{p.name}</div><div className="text-neutral-400">{formatMoney(p.salePrice)} · {p.unit}{mode==='labels'&&' · '+(encodeRetailBarcode(p.barcode)?p.barcode:'Sem EAN/UPC válido')}</div></div>{mode!=='catalog'&&<input aria-label={'Quantidade de '+p.name} disabled={selected[p.id]===undefined} type="number" min={mode==='labels'?1:0.001} step={mode==='labels'?1:0.001} max={mode==='labels'?100:10000} value={selected[p.id]??'1'} onChange={e=>setSelected(prev=>({...prev,[p.id]:e.target.value}))} className="w-20 p-2 bg-neutral-950 border border-neutral-700 rounded-lg text-right disabled:opacity-40"/>}</div>)}
    </div>
    <div className="flex items-center flex-wrap gap-2 justify-between"><span className="text-xs text-neutral-400">{selections.length} produto(s) selecionado(s){mode==='labels'?' · '+selections.reduce((sum,s)=>sum+(Number.isFinite(s.quantity)?s.quantity:0),0)+' etiquetas':mode==='quote'||mode==='order'?' · '+(Number.isFinite(total)?formatMoney(total/100):'Quantidade inválida'):''}</span><div className="flex gap-2"><button disabled={disabled||!selections.length||!storeName.trim()} className={button} type="button" onClick={()=>deliver(false)}><Download size={14}/> Baixar HTML</button><button disabled={disabled||!selections.length||!storeName.trim()} className="rounded-xl px-3 py-2 bg-amber-500 text-neutral-950 font-black text-xs flex gap-2 items-center disabled:opacity-40" type="button" onClick={()=>deliver(true)}><Printer size={14}/> Imprimir / PDF</button></div></div>
    {production&&mode==='catalog'&&<div className="rounded-xl border border-amber-800/50 p-3 space-y-2"><label className="flex gap-2 items-start text-xs text-neutral-300"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/>Autorizo tornar público o nome comercial da loja e os campos comerciais dos produtos selecionados por link revogável, durante 30 dias.</label><button type="button" disabled={busy||disabled||!consent||!selections.length||selections.length>100} className={button} onClick={persist}>{busy?'Publicando...':'Publicar catálogo online'}</button>{published&&<div className="flex flex-wrap gap-2 items-center"><a href={published} target="_blank" rel="noopener noreferrer" className="text-amber-300 text-xs font-bold">Abrir link publicado</a><button type="button" className={button} onClick={async()=>{try{await navigator.clipboard.writeText(published);setFeedback('Link copiado.')}catch{setFeedback('Abra o catálogo e copie o endereço do navegador.')}}}>Copiar link</button></div>}</div>}
    {production&&(mode==='quote'||mode==='order')&&<div className="flex flex-wrap gap-2 items-center"><button type="button" disabled={busy||disabled||!selections.length||selections.length>100||!Number.isFinite(total)} className={button+' border-amber-500 text-amber-300'} onClick={persist}>{busy?'Registrando...':'Registrar rascunho na loja'}</button><span className="text-xs text-neutral-400">Preços oficiais recalculados pelo servidor, sem reserva.</span></div>}
    {production&&<CommercialRecordList revision={revision} onChange={()=>setRevision(v=>v+1)}/>}
    {feedback&&<p role="status"  className="text-xs text-amber-200">{feedback}</p>}</>}
 </section>;
}
