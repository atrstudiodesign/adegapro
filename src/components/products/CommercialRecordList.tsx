import React,{useEffect,useState} from 'react';
import {RefreshCw,FileText,Download,Copy} from 'lucide-react';
import {commercialPersistence,type CommercialDraft,type CatalogPublication} from '../../services/commercialPersistence';
import {formatOperatingMoney} from '../../i18n/marketMoney';
import {buildCommercialDraft} from '../../domain/commercialDocuments';
import {adegaConfirm} from '../ui/AdegaDialog';

const button='rounded-lg border border-neutral-700 px-2 py-2 text-xs font-bold inline-flex gap-1.5 items-center disabled:opacity-40';
const fmtDate=(v:string)=>new Date(v).toLocaleDateString('pt-BR');
export const catalogLink=(token:string)=>'https://adegapro.vercel.app/catalogo#'+token;
export function downloadDraft(d:CommercialDraft) {
 const content=buildCommercialDraft(d.kind==='QUOTE'?'quote':'order',d.items.map(item=>({product:{id:item.product_id,name:item.name,unit:item.unit,sku:item.sku,barcode:'',brand:'',salePrice:item.unit_price,status:'ACTIVE'},quantity:item.quantity})),d.currency,d.store_name,d.reference,new Date(d.created_at),{id:d.id,status:d.status});
 const url=URL.createObjectURL(new Blob([content],{type:'text/html;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='adega-'+d.kind.toLowerCase()+'-'+d.id.slice(0,8)+'.html';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
}
export function CommercialRecordList({revision,onChange}:{revision:number;onChange:()=>void}){
 const [drafts,setDrafts]=useState<CommercialDraft[]>([]);
 const [catalogs,setCatalogs]=useState<CatalogPublication[]>([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[draftError,setDraftError]=useState(false),[catalogError,setCatalogError]=useState(false);
 const [generation,setGeneration]=useState(0);
 useEffect(()=>{
  let active=true;setLoading(true);setDrafts([]);setCatalogs([]);setDraftError(false);setCatalogError(false);
  void Promise.allSettled([commercialPersistence.list(),commercialPersistence.catalogs()]).then(results=>{
   if(!active)return;
   if(results[0].status==='fulfilled')setDrafts(results[0].value);else setDraftError(true);
   if(results[1].status==='fulfilled')setCatalogs(results[1].value);else setCatalogError(true);
   setLoading(false);
  });
  return()=>{active=false;};
 },[revision,generation]);
 const action=async(d:CommercialDraft,operation:'CONFIRM'|'CANCEL'|'CONVERT')=>{
  const label=operation==='CONFIRM'?'Confirmar':operation==='CANCEL'?'Cancelar':'Criar pedido';
  if(!await adegaConfirm({title:label+' documento?',message:operation==='CONFIRM'?'Registre o aceite manual do cliente. Não cria venda, pagamento nem reserva de estoque.':operation==='CONVERT'?'Um pedido preliminar será criado com os valores registrados no orçamento. Valide os valores no PDV antes de vender.':'O documento ficará cancelado no histórico; nenhum valor será estornado e o estoque não será afetado.',confirmLabel:label,tone:operation==='CANCEL'?'danger':'default'}))return;
  setBusy(true);setMessage('');
  try{await commercialPersistence.change(operation,d.id);setMessage('Histórico atualizado.');onChange();}
  catch(e){setMessage(e instanceof Error?e.message:'Não foi possível alterar o documento. Verifique a permissão e o estado.');}finally{setBusy(false);}
 };
 const revoke=async(c:CatalogPublication)=>{
  if(!await adegaConfirm({title:'Revogar link de catálogo?',message:'O link deixará de abrir imediatamente; arquivos já baixados por terceiros não podem ser recolhidos.',confirmLabel:'Revogar',tone:'danger'}))return;
  setBusy(true);setMessage('');try{await commercialPersistence.revoke(c.token);setMessage('Link revogado.');onChange();}catch{setMessage('Não foi possível revogar o link.');}finally{setBusy(false);}
 };
 return <section className="rounded-xl border border-neutral-700 p-3 space-y-4">
  <div className="flex gap-3 items-center justify-between"><h3 className="font-black text-sm">Histórico da loja ativa</h3><button className={button} type="button" disabled={busy||loading} onClick={()=>setGeneration(v=>v+1)}><RefreshCw size={13}/> Atualizar</button></div>
  {message&&<p className="text-xs text-amber-200" role="status">{message}</p>}
  {loading?<p className="text-xs text-neutral-400">Consultando banco da loja...</p>:<>
   <div><h4 className="text-xs font-bold text-amber-300">Orçamentos e pedidos (últimos 100)</h4>
   {draftError?<p className="text-xs text-neutral-400">Histórico indisponível para esta sessão. Confirme a conexão e a permissão de vendas.</p>:drafts.length===0?<p className="text-xs text-neutral-500">Nenhum documento registrado.</p>:drafts.map(d=><article key={d.id} className="mt-2 rounded-lg p-3 border border-neutral-800">
    <div className="flex flex-wrap justify-between gap-2 items-center"><div><span className="text-xs font-black">{d.kind==='QUOTE'?'Orçamento':'Pedido'} · {d.id.slice(0,8)} · {fmtDate(d.created_at)}</span><p className="text-[11px] text-neutral-400">{d.reference||'Sem referência'} · {d.items.length} item(ns){d.source_quote_id?' · originado de orçamento':''}</p><p className="font-bold">{formatOperatingMoney(Number(d.total),d.currency)}</p></div><span className="text-xs text-amber-300">{d.status==='DRAFT'?'RASCUNHO':d.status==='CONFIRMED'?'ACEITE MANUAL':'CANCELADO'}</span></div>
    <div className="mt-2 flex gap-2 flex-wrap"><button type="button" className={button} onClick={()=>downloadDraft(d)}><Download size={13}/> Baixar</button>{d.status==='DRAFT'&&<button type="button" className={button} disabled={busy} onClick={()=>action(d,'CONFIRM')}>Registrar aceite</button>}{d.kind==='QUOTE'&&d.status==='CONFIRMED'&&<button type="button" className={button} disabled={busy} onClick={()=>action(d,'CONVERT')}><FileText size={13}/> Criar pedido</button>}{d.status!=='CANCELLED'&&<button type="button" className={button} disabled={busy} onClick={()=>action(d,'CANCEL')}>Cancelar</button>}</div>
   </article>)}</div>
   <div><h4 className="text-xs font-bold text-amber-300">Links de catálogo (últimos 100)</h4>
   {catalogError?<p className="text-xs text-neutral-400">Catálogos indisponíveis para esta sessão. Requer permissão de editar produtos.</p>:catalogs.length===0?<p className="text-xs text-neutral-500">Nenhum link publicado.</p>:catalogs.map(c=>{const active=!c.revoked_at&&Date.parse(c.expires_at)>Date.now();return <article key={c.token} className="mt-2 p-3 rounded-lg border border-neutral-800"><div className="flex flex-wrap justify-between gap-2"><span className="text-xs font-bold">{c.count} produto(s) · {fmtDate(c.published_at)}</span><span className="text-xs text-neutral-400">{c.revoked_at?'Revogado':active?'Válido até '+fmtDate(c.expires_at):'Expirado'}</span></div>
    {active&&<div className="flex flex-wrap gap-2 items-center mt-2"><a href={catalogLink(c.token)} className={button} target="_blank" rel="noopener noreferrer">Abrir catálogo</a><button className={button} type="button" onClick={async()=>{try{await navigator.clipboard.writeText(catalogLink(c.token));setMessage('Link copiado.')}catch{setMessage('Abra o catálogo e copie o endereço do navegador.')}}}><Copy size={13}/> Copiar link</button><button className={button} type="button" disabled={busy} onClick={()=>revoke(c)}>Revogar</button></div>}</article>})}</div>
  </>}
  <p className="text-[11px] text-neutral-500">Aceite manual e pedido não são faturamento. Finalize a venda separadamente no PDV, após revalidar preço e disponibilidade.</p>
 </section>;
}
