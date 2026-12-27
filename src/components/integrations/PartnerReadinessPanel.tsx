import React, {useState} from 'react';
import {ExternalLink, ShieldCheck, Download} from 'lucide-react';
import {partnerIntegrationRequirements, partnerChecklistText, partnerReadiness, type PartnerId} from '../../domain/partnerReadiness';
import {StatusBadge} from '../ui/ProUi';

// No sending, storing, or requesting secrets. Checklist is a local review aid;
// checking an item cannot enable a provider or mark it as operational.
export function PartnerReadinessPanel(){
 const [checked,setChecked]=useState<Partial<Record<PartnerId,number[]>>>({});
 function download(id:PartnerId){
  const blob=new Blob([partnerChecklistText(id,checked[id]||[])],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='adega-checklist-'+id.toLowerCase()+'.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
 }
 return <section className="ap-panel p-4 sm:p-5 space-y-4" aria-label="Novas parcerias">
  <div className="flex gap-3 items-start"><ShieldCheck size={22} className="text-amber-400 shrink-0"/><div><h2 className="font-black">Certificação, pagamentos e recebíveis</h2><p className="text-xs text-neutral-400 mt-1">Integrações com parceiros do varejo: preparação e checklist técnico. Nenhuma conexão ou credencial foi criada, e nenhum pagamento, nota fiscal ou antecipação será iniciado aqui.</p></div></div>
  <div className="grid md:grid-cols-2 gap-3">{partnerIntegrationRequirements.map(p=>{
    const state=partnerReadiness(p.id);
    return <article key={p.id} className="p-4 rounded-xl border border-neutral-800 bg-neutral-950/70 space-y-3">
     <div className="flex justify-between items-start gap-2"><div><div className="text-[10px] uppercase tracking-wide text-amber-400 font-black">{p.category}</div><h3 className="font-black text-white mt-1">{p.name}</h3></div><StatusBadge tone="warning">{state?.status==='HOMOLOGATION_REQUIRED'?'NÃO HOMOLOGADO':'INDISPONÍVEL'}</StatusBadge></div>
     <p className="text-xs text-neutral-400">{p.summary}</p>
     <fieldset className="space-y-2"><legend className="text-xs font-bold text-neutral-300 mb-2">Requisitos a revisar ({(checked[p.id]||[]).length}/{p.requirements.length})</legend>{p.requirements.map((req,i)=><label key={req} className="flex items-start gap-2 text-xs text-neutral-300"><input type="checkbox" className="mt-0.5" checked={(checked[p.id]||[]).includes(i)} onChange={e=>setChecked(prev=>({...prev,[p.id]:e.target.checked?[...(prev[p.id]||[]),i]:(prev[p.id]||[]).filter(x=>x!==i)}))}/>{req}</label>)}</fieldset>
     <p className="rounded-lg p-2 text-[11px] border border-amber-900/60 text-amber-200 bg-amber-950/20">{p.boundary}</p>
     <div className="flex flex-wrap gap-2"><a href={p.documentation} rel="noopener noreferrer" target="_blank" className="inline-flex gap-1.5 items-center text-xs font-bold px-2 py-2 rounded-lg border border-neutral-700"><ExternalLink size={13}/> Documentação oficial</a><button type="button" onClick={()=>download(p.id)} className="inline-flex gap-1.5 items-center text-xs font-bold px-2 py-2 rounded-lg border border-neutral-700"><Download size={13}/> Baixar checklist</button></div>
    </article>
  })}</div>
  <p className="text-[11px] text-neutral-500">Marcas de revisão são temporárias nesta tela e não comprovam homologação. A liberação depende de implantação backend, contratos e evidência oficial do provedor por loja.</p>
 </section>;
}
