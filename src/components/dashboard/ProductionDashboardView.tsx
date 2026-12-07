import { ExchangeRatesFeed } from './ExchangeRatesFeed';
import { useOperatingMoney } from '../../i18n/OperatingMoney';
import { useLanguage } from '../../i18n/Language';
import React,{useEffect,useMemo,useState} from 'react';
import { BarChart3, Boxes, CalendarClock, CreditCard, Database, ReceiptText, RefreshCw, ShoppingCart, TrendingUp, Users, Wallet } from 'lucide-react';
import { productionDb } from '../../services/productionDb';
import { EmptyState, MetricCard, PageHeader, ProductThumb, StatusBadge } from '../ui/ProUi';

export const ProductionDashboardView:React.FC<{onNavigate:(tab:string)=>void}> = ({onNavigate}) => {
  const {t}=useLanguage();
  const {formatMoney}=useOperatingMoney();
  const money = (amount: unknown) => formatMoney(Number(amount || 0));
  const[products,setProducts]=useState<any[]>([]);
  const[customers,setCustomers]=useState<any[]>([]);
  const[sessions,setSessions]=useState<any[]>([]);
  const[expiry,setExpiry]=useState<any[]>([]);
  const[stockMoves,setStockMoves]=useState<any[]>([]);
  const[analytics,setAnalytics]=useState<any>({});
  const[shiftSummary,setShiftSummary]=useState<any>({day_revenue:0,day_count:0,shifts:[]});
  const[busy,setBusy]=useState(true);
  const[error,setError]=useState('');
  const[rankingMode,setRankingMode]=useState<'quantity'|'revenue'>('quantity');
  const[paymentMode,setPaymentMode]=useState<'amount'|'count'>('amount');

  const load=async()=>{
    setBusy(true);setError('');
    try{
      const[p,c,s,e,a,sh,sm]=await Promise.all([
        productionDb.getProducts(),
        productionDb.getCustomers(),
        productionDb.getCashSessions(),
        productionDb.getExpiryAlerts(30),
        productionDb.getDashboardAnalytics(),
        productionDb.getStoreShiftSummary(),
        productionDb.getStockMovements()
      ]);
      setProducts(p);setCustomers(c);setSessions(s);setExpiry(e);setAnalytics(a||{});setShiftSummary(sh||{day_revenue:0,day_count:0,shifts:[]});setStockMoves(sm||[]);
    }catch(err:any){setError(err?.message||'Falha ao carregar dashboard.');}
    finally{setBusy(false);}
  };
  useEffect(()=>{void load();const id=window.setInterval(()=>void load(),30000);return()=>window.clearInterval(id);},[]);

  const low=useMemo(()=>products.filter(p=>!p.isCombo&&p.currentStock<=p.minStock),[products]);
  const openSessions=sessions.filter(s=>s.status==='ABERTO');
  const openCash=openSessions.length;
  const staleCash=useMemo(()=>openSessions.map((session:any)=>({...session,openHours:Math.max(0,(Date.now()-new Date(session.openedAt||session.opened_at).getTime())/3600000)})).filter((session:any)=>session.openHours>=12).sort((a:any,b:any)=>b.openHours-a.openHours),[sessions]);
  const today=analytics?.today||{};
  const last7=Array.isArray(analytics?.last7)?analytics.last7:[];
  const channels=Array.isArray(analytics?.channels)?analytics.channels:[];
  const payments=Array.isArray(analytics?.payments)?analytics.payments:[];
  const topProducts=Array.isArray(analytics?.top_products)?analytics.top_products:[];
  const topCategories=Array.isArray(analytics?.top_categories)?analytics.top_categories:[];
  const maxRevenue=Math.max(1,...last7.map((x:any)=>Number(x.revenue||0)));
  const inventoryInsights=useMemo(()=>products.filter((p:any)=>!p.isCombo).map((p:any)=>{const pm=stockMoves.filter((m:any)=>m.product_id===p.id);const exits30=pm.filter((m:any)=>Date.now()-new Date(m.created_at).getTime()<=30*86400000&&Number(m.next_stock||0)<Number(m.previous_stock||0)).reduce((n:number,m:any)=>n+Math.abs(Number(m.next_stock||0)-Number(m.previous_stock||0)),0);const lastExit=pm.filter((m:any)=>Number(m.next_stock||0)<Number(m.previous_stock||0)).sort((a:any,b:any)=>String(b.created_at).localeCompare(String(a.created_at)))[0];const stagnantDays=lastExit?Math.floor((Date.now()-new Date(lastExit.created_at).getTime())/86400000):999;const suggested=Math.max(0,Math.ceil(Math.max(Number(p.minStock||0),exits30)-Number(p.currentStock||0)));return{p,exits30,stagnantDays,suggested};}),[products,stockMoves]);
  const topExit=[...inventoryInsights].filter(x=>x.exits30>0).sort((a,b)=>b.exits30-a.exits30).slice(0,5);
  const stagnantItems=inventoryInsights.filter(x=>x.p.currentStock>0&&x.stagnantDays>=30).sort((a,b)=>b.stagnantDays-a.stagnantDays).slice(0,5);
  const restockItems=inventoryInsights.filter(x=>x.suggested>0).sort((a,b)=>b.suggested-a.suggested).slice(0,8);
  const payables=analytics?.payables||{};
  const receivables=analytics?.receivables||{};

  return <div className="flex-1 p-3 sm:p-4 lg:p-6 overflow-y-auto space-y-5 bg-transparent">
    <PageHeader eyebrow="Visão geral" title={t("Dashboard da operação")} description={t("Indicadores reais do tenant e da loja ativa, sincronizados com vendas, estoque, caixa e financeiro.")} actions={
      <button disabled={busy} onClick={()=>void load()} className="px-3 py-2 rounded-xl border border-neutral-700 text-xs text-neutral-300 flex items-center gap-2 hover:border-amber-500/40"><RefreshCw size={14}/>{busy?t("Atualizando..."):t("Atualizar")}</button>
    }/>
    {error&&<div className="p-3 rounded-xl border border-rose-800 bg-rose-950/40 text-rose-300 text-xs">{error}</div>}

    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
      <MetricCard label={t("Vendas hoje")} value={busy?'—':today.count||0} icon={ShoppingCart} onClick={()=>onNavigate('sales')}/>
      <MetricCard label={t("Faturamento")} value={busy?'—':money(shiftSummary.day_revenue??today.revenue)} icon={TrendingUp} tone="emerald" onClick={()=>onNavigate('sales')}/>
      <MetricCard label={t("Ticket médio")} value={busy?'—':money(today.ticket)} icon={ReceiptText} tone="sky" onClick={()=>onNavigate('reports')}/>
      <MetricCard label={t("Clientes")} value={busy?'—':customers.length} icon={Users} onClick={()=>onNavigate('customers')}/>
      <MetricCard label={t("Estoque baixo")} value={busy?'—':low.length} icon={Boxes} tone={low.length?'rose':'emerald'} onClick={()=>onNavigate('stock')}/>
      <MetricCard label="Vencendo ≤30d" value={busy?'—':expiry.length} icon={CalendarClock} tone={expiry.length?'rose':'emerald'} onClick={()=>onNavigate('purchases')}/>
      <MetricCard label={t("Caixas abertos")} value={busy?'—':openCash} icon={Wallet} tone={openCash?'emerald':'amber'} onClick={()=>onNavigate('cash')}/>
      <MetricCard label={t("A pagar")} value={busy?'—':money(payables.pending)} icon={CreditCard} tone={Number(payables.pending||0)>0?'rose':'emerald'} onClick={()=>onNavigate('finance')}/>
      <MetricCard label={t("A receber")} value={busy?'—':money(receivables.pending)} icon={CreditCard} tone="violet" onClick={()=>onNavigate('finance')}/>
      <MetricCard label={t("Produtos")} value={busy?'—':products.length} icon={Boxes} tone="amber" onClick={()=>onNavigate('products')}/>
    </div>

    {staleCash.length>0&&<section className="p-4 rounded-2xl border border-amber-700/60 bg-amber-950/20"><div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div><div className="flex items-center gap-2"><StatusBadge tone="warning">{t("ATENÇÃO")}</StatusBadge><h2 className="font-black text-white">Caixa aberto há tempo excessivo</h2></div><p className="text-[10px] text-neutral-400 mt-1">Alerta administrativo. Nenhum caixa é fechado automaticamente.</p></div><button onClick={()=>onNavigate('cash')} className="px-3 py-2 rounded-xl border border-amber-600/50 text-[10px] font-black text-amber-300">{t("REVISAR CAIXAS")}</button></div><div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-2 mt-3">{staleCash.map((session:any)=><button key={session.id} onClick={()=>onNavigate('cash')} className="p-3 rounded-xl bg-neutral-950/80 border border-amber-800/50 text-left"><div className="flex justify-between gap-2"><strong className="text-xs text-white truncate">{session.operatorName||session.operator_name||'Operador'}</strong><span className="text-[10px] font-black text-amber-400">{session.openHours>=24?Math.floor(session.openHours/24)+'d '+Math.floor(session.openHours%24)+'h':Math.floor(session.openHours)+'h'} aberto</span></div><div className="text-[10px] text-neutral-500 mt-1">{session.registerName||session.cashRegisterName||'Caixa'} · desde {new Date(session.openedAt||session.opened_at).toLocaleString('pt-BR')}</div><div className="text-[9px] text-neutral-600 mt-2">Verifique se o turno ainda está em operação antes de qualquer fechamento.</div></button>)}</div></section>}

    <section className="ap-panel p-4"><div className="flex items-center justify-between gap-3"><div><h2 className="font-black text-white">{t("Alertas de validade")}</h2><p className="text-[10px] text-neutral-500 mt-1">Lotes vencidos e próximos do vencimento · loja ativa</p></div><button onClick={()=>onNavigate('stock')} className="text-[10px] font-black text-amber-400">{t("VER ESTOQUE")}</button></div><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-2 mt-3">{expiry.length?expiry.slice(0,12).map((x:any)=><div key={x.batch_id} className={`p-3 rounded-xl border text-xs ${Number(x.days_to_expiry)<0?'bg-rose-950/40 border-rose-800':Number(x.days_to_expiry)<=7?'bg-orange-950/30 border-orange-800':Number(x.days_to_expiry)<=15?'bg-amber-950/25 border-amber-800':'bg-neutral-950 border-neutral-800'}`}><div className="font-black truncate">{x.product_name}</div><div className={`mt-1 font-bold ${Number(x.days_to_expiry)<0?'text-rose-400':Number(x.days_to_expiry)<=7?'text-orange-300':'text-amber-300'}`}>{Number(x.days_to_expiry)<0?`VENCIDO há ${Math.abs(Number(x.days_to_expiry))}d`:Number(x.days_to_expiry)===0?t("VENCE HOJE"):`vence em ${x.days_to_expiry}d`}</div><div className="text-[9px] text-neutral-500 mt-1">{t("Lote")+" "} {x.lot_number||'—'} · saldo {Number(x.quantity_remaining)}</div></div>):<div className="text-xs text-neutral-500">Nenhum lote vencido ou vencendo nos próximos 30 dias.</div>}</div></section>

    <section className="ap-panel p-4"><div className="flex items-center justify-between gap-3"><div><h2 className="font-black text-white">Faturamento por turno · hoje</h2><p className="text-[10px] text-neutral-500 mt-1">Atualização automática a cada 30 segundos · somente loja ativa</p></div><div className="font-mono text-lg font-black text-emerald-400">{money(shiftSummary.day_revenue)}</div></div><div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">{(shiftSummary.shifts||[]).length?(shiftSummary.shifts||[]).map((sh:any)=><div key={sh.id} className="p-3 rounded-xl bg-neutral-950 border border-neutral-800"><div className="flex justify-between gap-2"><div className="text-xs font-black truncate">{sh.operator_name}</div><StatusBadge tone={sh.status==='ABERTO'?'success':'neutral'}>{sh.status}</StatusBadge></div><div className="text-[10px] text-neutral-500 mt-2">{new Date(sh.opened_at).toLocaleString('pt-BR')} → {sh.closed_at?new Date(sh.closed_at).toLocaleString('pt-BR'):'agora'}</div><div className="mt-2 flex justify-between text-xs"><span>{sh.sales_count} venda(s)</span><strong className="text-amber-400">{money(sh.revenue)}</strong></div><div className="mt-3 pt-3 border-t border-neutral-800 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px]"><span className="text-neutral-500">{t("Entrada de caixa")}</span><strong className="text-emerald-400 text-right">{money(Number(sh.initial_balance||0)+Number(sh.total_supplies||0))}</strong><span className="text-neutral-500">{t("Saída de caixa")}</span><strong className="text-rose-400 text-right">{money(sh.total_withdrawals)}</strong><span className="text-neutral-500">{t("Saldo esperado")}</span><strong className="text-white text-right">{money(sh.expected_cash)}</strong>{sh.status==='FECHADO'&&<><span className="text-neutral-500">{t("Fechamento")}</span><strong className="text-white text-right">{money(sh.counted_cash)}</strong></>}</div></div>):<div className="text-xs text-neutral-500">Nenhum turno registrado hoje nesta loja.</div>}</div></section>

    <ExchangeRatesFeed />
    <div className="grid xl:grid-cols-[1.6fr_1fr] gap-4">
      <section className="ap-panel p-4 sm:p-5 bg-gradient-to-br from-neutral-900/90 to-neutral-950">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-black text-white text-base flex items-center gap-2"><BarChart3 size={19} className="text-amber-400"/>{t("Vendas dos últimos 7 dias")}</h2><p className="text-[10px] text-neutral-500 mt-1">Receita diária por dia da semana</p></div><span className="px-3 py-1.5 rounded-lg bg-amber-400 text-neutral-950 text-xs font-black">7 dias</span></div>
        {last7.length?<div className="h-60 mt-5 flex items-end gap-2 sm:gap-3 border-b border-neutral-800 pb-2">{last7.map((x:any)=><div key={String(x.date)} className="flex-1 min-w-0 h-full flex flex-col items-center justify-end gap-1"><div className="text-[10px] font-black text-white truncate max-w-full" title={money(x.revenue)}>{money(x.revenue)}</div><div title={money(x.revenue)} className="w-full max-w-20 rounded-t-lg bg-gradient-to-t from-amber-700 via-amber-500 to-yellow-300 min-h-1" style={{height:`${Math.max(3,Number(x.revenue||0)/maxRevenue*160)}px`}}/><div className="text-[10px] text-neutral-400">{new Date(String(x.date)+'T00:00:00').toLocaleDateString('pt-BR',{weekday:'short'})}</div></div>)}</div>:<div className="mt-5"><EmptyState title={t("Sem vendas no período")} description="O gráfico será preenchido conforme as vendas forem registradas."/></div>}
      </section>
      <section className="ap-panel p-4 sm:p-5 bg-gradient-to-br from-neutral-900/90 to-neutral-950">
        <h2 className="font-black text-white text-base flex items-center gap-2"><ShoppingCart size={19} className="text-amber-400"/>{t("Canais de venda")}</h2><p className="text-[10px] text-neutral-500 mt-1">Participação na receita · últimos 30 dias</p>
        <div className="mt-5 space-y-4">{channels.length?channels.map((ch:any,i:number)=>{const total=channels.reduce((sum:number,x:any)=>sum+Number(x.amount||0),0)||1;const pct=Number(ch.amount||0)/total*100;const colors=['bg-amber-400','bg-emerald-400','bg-sky-400','bg-violet-400'];return <div key={ch.channel}><div className="flex justify-between items-center text-xs gap-2"><span className="font-bold text-neutral-200">{ch.channel==='PDV'?'PDV / Balcão':ch.channel}</span><span className="font-black text-white">{pct.toFixed(0)}%</span></div><div className="flex items-center gap-3 mt-1.5"><div className="h-2.5 flex-1 rounded-full bg-neutral-800 overflow-hidden"><div className={`h-full rounded-full ${colors[i%colors.length]}`} style={{width:`${pct}%`}}/></div><span className="text-[10px] font-mono text-neutral-400 whitespace-nowrap">{money(ch.amount)}</span></div></div>}):<div className="text-xs text-neutral-500">Ainda não há canais com vendas pagas.</div>}</div>
      </section>
    </div>

    <div className="grid xl:grid-cols-3 gap-4">
      <section className="ap-panel p-4 bg-gradient-to-br from-neutral-900/90 to-neutral-950">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-black text-white text-base flex items-center gap-2"><TrendingUp size={18} className="text-amber-400"/>{t("Produtos mais vendidos")}</h2><p className="text-[10px] text-neutral-500">{t("Últimos 30 dias")}</p></div><div className="flex gap-1"><button onClick={()=>setRankingMode('quantity')} className={`px-2 py-1.5 rounded-lg text-[10px] font-bold ${rankingMode==='quantity'?'bg-amber-400 text-neutral-950':'border border-neutral-700 text-neutral-400'}`}>{t("Quantidade")}</button><button onClick={()=>setRankingMode('revenue')} className={`px-2 py-1.5 rounded-lg text-[10px] font-bold ${rankingMode==='revenue'?'bg-amber-400 text-neutral-950':'border border-neutral-700 text-neutral-400'}`}>{t("Valor")}</button></div></div>
        <div className="mt-4 space-y-1.5">{topProducts.length?[...topProducts].sort((a:any,b:any)=>Number(b[rankingMode]||0)-Number(a[rankingMode]||0)).slice(0,5).map((tp:any,i:number)=>{const prod=products.find(x=>x.id===tp.product_id);return <div key={tp.product_id} className="flex items-center gap-2.5 p-2 rounded-xl bg-neutral-950/80 border border-neutral-800"><span className="w-6 text-center text-xs font-black text-amber-400">{i+1}</span><ProductThumb src={prod?.imageUrl} alt={tp.name} size="sm"/><div className="min-w-0 flex-1"><div className="text-xs font-bold truncate">{tp.name}</div><div className="text-[10px] text-neutral-500">{Number(tp.quantity||0).toFixed(0)} un.</div></div><span className="font-mono text-xs font-black text-amber-400 whitespace-nowrap">{money(tp.revenue)}</span></div>}):<div className="text-xs text-neutral-500">Sem ranking de produtos ainda.</div>}</div>
        <button onClick={()=>onNavigate('products')} className="mt-3 text-xs font-bold text-amber-400">{t("Ver catálogo →")}</button>
      </section>
      <section className="ap-panel p-4 bg-gradient-to-br from-neutral-900/90 to-neutral-950">
        <div className="flex items-center justify-between gap-2"><div><h2 className="font-black text-white text-base flex items-center gap-2"><CreditCard size={18} className="text-amber-400"/>{t("Formas de pagamento")}</h2><p className="text-[10px] text-neutral-500">{t("Últimos 30 dias")}</p></div><div className="flex gap-1"><button onClick={()=>setPaymentMode('amount')} className={`px-2 py-1.5 rounded-lg text-[10px] font-bold ${paymentMode==='amount'?'bg-amber-400 text-neutral-950':'border border-neutral-700 text-neutral-400'}`}>{t("Valor")}</button><button onClick={()=>setPaymentMode('count')} className={`px-2 py-1.5 rounded-lg text-[10px] font-bold ${paymentMode==='count'?'bg-amber-400 text-neutral-950':'border border-neutral-700 text-neutral-400'}`}>{t("Quantidade")}</button></div></div>
        <div className="mt-4 space-y-3">{payments.length?payments.map((pay:any,i:number)=>{const total=payments.reduce((s:number,x:any)=>s+Number(x[paymentMode]||0),0)||1;const pct=Number(pay[paymentMode]||0)/total*100;const colors=['bg-emerald-400','bg-sky-400','bg-violet-400','bg-rose-400','bg-neutral-400'];return <div key={pay.method}><div className="flex items-center justify-between gap-2 text-xs"><span className="font-bold">{pay.method} <small className="text-neutral-500 font-normal">· {pay.count} lançamentos</small></span><span className="font-mono font-black text-amber-400">{money(pay.amount)}</span></div><div className="mt-1.5 flex items-center gap-2"><div className="h-2 flex-1 rounded-full bg-neutral-800 overflow-hidden"><div className={`h-full rounded-full ${colors[i%colors.length]}`} style={{width:`${pct}%`}}/></div><span className="text-[10px] text-neutral-400 w-9 text-right">{pct.toFixed(0)}%</span></div></div>}):<div className="text-xs text-neutral-500">Sem pagamentos no período.</div>}</div>
      </section>
      <section className="ap-panel p-4 bg-gradient-to-br from-neutral-900/90 to-neutral-950 space-y-3">
        <h2 className="font-black text-white text-base flex items-center gap-2"><CalendarClock size={18} className="text-amber-400"/>{t("Alertas operacionais")}</h2>
        <button onClick={()=>onNavigate('stock')} className="w-full p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3 text-left"><span><span className="block text-xs font-bold">{t("Estoque baixo")}</span><span className="text-[10px] text-neutral-500">{low.length} produto(s) com estoque mínimo</span></span><StatusBadge tone={low.length?'danger':'success'}>{low.length?t("ATENÇÃO"):'OK'}</StatusBadge></button>
        <button onClick={()=>onNavigate('purchases')} className="w-full p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3 text-left"><span><span className="block text-xs font-bold">Validades</span><span className="text-[10px] text-neutral-500">{expiry.length} lote(s) em até 30 dias</span></span><StatusBadge tone={expiry.length?'warning':'success'}>{expiry.length?'REVISAR':'OK'}</StatusBadge></button>
        <button onClick={()=>onNavigate('finance')} className="w-full p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3 text-left"><span><span className="block text-xs font-bold">{t("Contas vencidas")}</span><span className="text-[10px] text-neutral-500">{t("Pagar")+" "} {money(payables.overdue)} · Receber {money(receivables.overdue)}</span></span><StatusBadge tone={Number(payables.overdue||0)+Number(receivables.overdue||0)>0?'danger':'success'}>FINANCEIRO</StatusBadge></button>
        <button onClick={()=>onNavigate('cash')} className="w-full p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3 text-left"><span><span className="block text-xs font-bold">Troca de turno</span><span className="text-[10px] text-neutral-500">{staleCash.length} caixa(s) aberto(s) há 12h ou mais</span></span><StatusBadge tone={staleCash.length?'danger':'success'}>{staleCash.length?'PENDÊNCIA':'OK'}</StatusBadge></button>
      </section>
    </div>

    <div className="grid xl:grid-cols-3 gap-4">
      <section className="ap-panel p-4"><div className="flex justify-between"><div><h2 className="font-black text-white">{t("Reposição sugerida")}</h2><p className="text-[10px] text-neutral-500">Giro 30d + mínimo + saldo</p></div><button onClick={()=>onNavigate('stock')} className="text-[10px] font-black text-amber-400">INVENTÁRIO</button></div><div className="mt-3 space-y-2">{restockItems.length?restockItems.map(x=><div key={x.p.id} className="flex justify-between gap-3 p-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs"><span className="truncate">{x.p.name}<small className="block text-neutral-500">saldo {x.p.currentStock} · saída {x.exits30}</small></span><strong className="text-emerald-400 shrink-0">{t("Comprar")+" "} {x.suggested}</strong></div>):<div className="text-xs text-neutral-500">Nenhuma reposição sugerida.</div>}</div></section>
      <section className="ap-panel p-4"><h2 className="font-black text-white">Maior saída · 30 dias</h2><p className="text-[10px] text-neutral-500">Ranking rápido de giro</p><div className="mt-3 space-y-2">{topExit.length?topExit.map((x,i)=><div key={x.p.id} className="flex justify-between gap-3 p-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs"><span><b className="text-amber-400 mr-2">#{i+1}</b>{x.p.name}</span><strong>{x.exits30} {x.p.unit}</strong></div>):<div className="text-xs text-neutral-500">Sem saídas no período.</div>}</div></section>
      <section className="ap-panel p-4"><h2 className="font-black text-white">{t("Estoque estacionado")}</h2><p className="text-[10px] text-neutral-500">Com saldo e sem saída ≥30 dias</p><div className="mt-3 space-y-2">{stagnantItems.length?stagnantItems.map(x=><div key={x.p.id} className="flex justify-between gap-3 p-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs"><span className="truncate">{x.p.name} · saldo {x.p.currentStock}</span><strong className="text-rose-300 shrink-0">{x.stagnantDays>=999?'sem saída':x.stagnantDays+'d'}</strong></div>):<div className="text-xs text-neutral-500">Nenhum item estacionado.</div>}</div></section>
    </div>

    <section className="ap-panel p-4">
      <div className="flex items-center justify-between gap-3"><div><h2 className="font-black text-white">{t("Categorias mais vendidas")}</h2><p className="text-[10px] text-neutral-500 mt-1">Receita por categoria nos últimos 30 dias</p></div><BarChart3 size={18} className="text-amber-400"/></div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
        {topCategories.length?topCategories.map((cat:any,i:number)=><div key={cat.category_id||i} className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-3"><div className="min-w-0"><div className="text-xs font-black truncate">{cat.name}</div><div className="text-[10px] text-neutral-500">{Number(cat.quantity||0).toFixed(0)} item(ns) vendidos</div></div><div className="font-mono text-xs text-amber-400 whitespace-nowrap">{money(cat.revenue)}</div></div>):<div className="sm:col-span-2 xl:col-span-3"><EmptyState title="Sem categorias no ranking" description="O ranking será preenchido automaticamente conforme houver vendas pagas."/></div>}
      </div>
    </section>

    <div className="p-4 rounded-2xl bg-emerald-950/15 border border-emerald-800/40 text-xs text-neutral-400 flex items-start gap-2"><Database size={15} className="text-emerald-400 shrink-0 mt-0.5"/>Dados do dashboard são calculados no backend da loja atual. Nenhum indicador usa dados de outro tenant.</div>
  </div>;
};