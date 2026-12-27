import React,{useEffect,useState} from 'react';
import {Package,RefreshCw} from 'lucide-react';
import {readPublicCatalog,type PublicCatalog} from '../../services/commercialPersistence';
import {formatOperatingMoney,isOperatingCurrency} from '../../i18n/marketMoney';

const tokenPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function PublicCatalogPage(){
 const [catalog,setCatalog]=useState<PublicCatalog|null>(null);
 const [loading,setLoading]=useState(true),[reload,setReload]=useState(0);
 useEffect(()=>{
  setCatalog(null);setLoading(true);let active=true;let timer:ReturnType<typeof setInterval>|undefined;
  const token=location.hash.slice(1);
  async function load(){
   if(!tokenPattern.test(token)){if(active){setCatalog(null);setLoading(false);}return;}
   try{const result=await readPublicCatalog(token);if(active)setCatalog(result&&isOperatingCurrency(result.currency)&&Array.isArray(result.items)&&result.items.length<=100?result:null);}
   catch{if(active)setCatalog(null);}
   finally{if(active)setLoading(false);}
  }
  void load();timer=setInterval(load,60000);window.addEventListener('focus',load);
  const hashChange=()=>setReload(v=>v+1);window.addEventListener('hashchange',hashChange);
  return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',load);window.removeEventListener('hashchange',hashChange);};
 },[reload]);
 if(loading)return <main className="min-h-screen grid place-items-center bg-neutral-950 text-neutral-300">Carregando catálogo...</main>;
 if(!catalog||Date.parse(catalog.expires_at)<=Date.now())return <main className="min-h-screen grid place-content-center p-5 bg-neutral-950 text-white"><Package className="mx-auto text-neutral-500" size={32}/><h1 className="text-xl font-black mt-4">Catálogo indisponível</h1><p className="max-w-md text-sm text-neutral-400 mt-2">O link é inválido, expirou, foi revogado ou a consulta não está disponível.</p><button className="mt-4 p-3 rounded-xl border border-neutral-700 inline-flex justify-center gap-2" onClick={()=>{setLoading(true);setReload(v=>v+1)}}><RefreshCw size={15}/> Tentar novamente</button></main>;
 return <main className="min-h-screen bg-neutral-950 text-white p-4 sm:p-8"><div className="max-w-5xl mx-auto space-y-6"><header className="rounded-3xl border border-neutral-800 p-6 bg-neutral-900"><div className="text-xs uppercase tracking-widest text-amber-400 font-black">Catálogo compartilhado</div><h1 className="text-3xl font-black mt-2 break-words">{catalog.store_name}</h1><p className="text-sm mt-2 text-neutral-400">{catalog.items.length} produto(s) · publicado em {new Date(catalog.published_at).toLocaleDateString('pt-BR')}</p></header><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{catalog.items.map((p,i)=><article className="rounded-2xl bg-neutral-900 border border-neutral-800 p-5" key={i}><Package size={18} className="text-neutral-500"/><h2 className="mt-3 font-bold break-words">{p.name}</h2><p className="text-xs text-neutral-400 break-words">{[p.brand,p.package_size,p.unit].filter(Boolean).join(' · ')}</p><p className="mt-3 text-xl font-black text-amber-300">{formatOperatingMoney(Number(p.sale_price),catalog.currency)}</p></article>)}</div><footer className="text-xs text-neutral-400">Preço da data de publicação, sujeito à confirmação e disponibilidade no estabelecimento. Catálogo informativo; não realiza venda, pagamento ou reserva.</footer></div></main>;
}
