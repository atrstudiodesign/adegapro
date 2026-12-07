import { useOperatingMoney } from '../../i18n/OperatingMoney';
import { useLanguage } from '../../i18n/Language';
import QRCode from 'qrcode';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, ShoppingCart, Trash2, Plus, Minus, CheckCircle2, Package,
  ScanLine, UserRound, Printer, Banknote, QrCode, CreditCard, MoreHorizontal,
  X, WalletCards, Store as StoreIcon, Cable, Wifi, WifiOff
} from 'lucide-react';
import { productionDb } from '../../services/productionDb';
import { recordContingencyDraft } from '../../services/offlineContingencyJournal';
import type { CashRegister, CashSession, Category, Customer, Product, Store, User } from '../../types';
import { QuickSaleModal } from './QuickSaleModal';
import { publishCustomerDisplay } from '../../services/desktopWindows';

interface Props {
  currentUser: User;
  currentSession?: CashSession;
  onNavigate: (tab:string)=>void;
  onSessionUpdated:()=>void|Promise<void>;
}
type Line={product:Product;quantity:number};
type PayMethod='DINHEIRO'|'PIX'|'DEBITO'|'CREDITO'|'VOUCHER'|'FIADO';

const normalizeSearch=(value:string|undefined|null)=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

export const ProductionPosScreen:React.FC<Props>=({currentUser,currentSession,onNavigate,onSessionUpdated})=>{
  const { currency, currencyLabel, formatMoney: money } = useOperatingMoney();
  const {t}=useLanguage();
  const [products,setProducts]=useState<Product[]>([]);
  const [customers,setCustomers]=useState<Customer[]>([]);
  const [categories,setCategories]=useState<Category[]>([]);
  const [registers,setRegisters]=useState<CashRegister[]>([]);
  const [store,setStore]=useState<Store|undefined>();
  const [selectedCategory,setSelectedCategory]=useState('ALL');
  const [query,setQuery]=useState('');
  const [sortBy,setSortBy]=useState('name');
  const [brandFilter,setBrandFilter]=useState('ALL');
  const [stockFilter,setStockFilter]=useState('ALL');
  const [priceFilter,setPriceFilter]=useState('ALL');
  const [productView,setProductView]=useState<'grid'|'list'>('grid');
  const [showIntegrations,setShowIntegrations]=useState(false);
  const [customerExpanded,setCustomerExpanded]=useState(false);
  const [receiptExpanded,setReceiptExpanded]=useState(false);
  const [customerQuery,setCustomerQuery]=useState('');
  const [showCustomerResults,setShowCustomerResults]=useState(false);
  const [cart,setCart]=useState<Line[]>([]);
  const [customerId,setCustomerId]=useState('');
  const [discount,setDiscount]=useState(0);
  const [method,setMethod]=useState<PayMethod>('DINHEIRO');
  const [tendered,setTendered]=useState('');
  const [busy,setBusy]=useState(false);
  // A single checkout attempt keeps its idempotency key across retries.
  const checkoutIdRef=useRef<{fingerprint:string;id:string}|null>(null);
  const offlineScopeRef=useRef<{tenantId:string;storeId:string}|null>(null);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [openingBalance,setOpeningBalance]=useState('100');
  const [selectedRegisterId,setSelectedRegisterId]=useState('');
  const [miniPdvOpen,setMiniPdvOpen]=useState(false);
  const [lastReceipt,setLastReceipt]=useState<any>(null);
  const [cardOpen,setCardOpen]=useState(false);
  const [pixConfig,setPixConfig]=useState<any>(null);const [pixQr,setPixQr]=useState('');const [pixOpen,setPixOpen]=useState(false);const [pixStatus,setPixStatus]=useState<'PENDING'|'CANCELLED'|'PAID'>('PENDING');
  const [integrationConfigs,setIntegrationConfigs]=useState<any[]>([]);
  const searchRef=useRef<HTMLInputElement>(null);

  const load=async()=>{
    try{
      const [p,c,cats,regs,s,integrations,pix]=await Promise.all([
        productionDb.getProducts(),
        productionDb.getCustomers(),
        productionDb.getCategories(),
        productionDb.getCashRegisters(),
        productionDb.getStore(),
        productionDb.getIntegrationWebhookConfigs().catch(()=>[]),
        productionDb.getPixConfig().catch(()=>null)
      ]);
      const scope=await productionDb.getContext();
      offlineScopeRef.current={tenantId:scope.tenantId,storeId:scope.storeId};
      setProducts(p.filter(x=>x.status==='ACTIVE'));
      setCustomers(c);
      setCategories(cats.filter(x=>x.active));
      setRegisters(regs);
      setStore(s);
      setIntegrationConfigs(integrations);setPixConfig(pix);
      setSelectedRegisterId(prev=>prev||regs.find(r=>r.status==='FECHADO')?.id||regs[0]?.id||'');
    }catch(e:any){
      setError(e?.message||'Falha ao carregar PDV.');
    }
  };
  useEffect(()=>{void load();},[]);

  const visibleProducts=useMemo(()=>{
    const q=normalizeSearch(query);
    let base=products;
    if(q){
      base=products.filter(p=>[p.name,p.barcode,p.sku,p.brand,p.packageSize].map(normalizeSearch).join(' ').includes(q));
    }else if(selectedCategory!=='ALL'){
      base=products.filter(p=>p.categoryId===selectedCategory);
    }
    if(brandFilter!=='ALL')base=base.filter(p=>p.brand===brandFilter);
    if(stockFilter==='IN_STOCK')base=base.filter(p=>p.isCombo||p.currentStock>0);
    if(stockFilter==='LOW')base=base.filter(p=>!p.isCombo&&p.currentStock>0&&p.currentStock<=5);
    if(priceFilter==='UNDER_20')base=base.filter(p=>p.salePrice<20);
    if(priceFilter==='20_50')base=base.filter(p=>p.salePrice>=20&&p.salePrice<=50);
    if(priceFilter==='OVER_50')base=base.filter(p=>p.salePrice>50);
    return [...base].sort((a,b)=>sortBy==='price_asc'?a.salePrice-b.salePrice:sortBy==='price_desc'?b.salePrice-a.salePrice:a.name.localeCompare(b.name,'pt-BR'));
  },[query,products,selectedCategory,sortBy,brandFilter,stockFilter,priceFilter]);

  const filteredCustomers=useMemo(()=>{
    const q=normalizeSearch(customerQuery);
    if(!q)return customers.slice(0,6);
    return customers.filter(c=>[c.name,c.phone,c.whatsapp,c.cpf].map(normalizeSearch).join(' ').includes(q)).slice(0,8);
  },[customers,customerQuery]);

  const selectedCustomer=customers.find(c=>c.id===customerId);
  const subtotal=cart.reduce((s,l)=>s+l.product.salePrice*l.quantity,0);
  const total=Math.max(0,subtotal-discount);
  const tenderedNumber=Number((tendered||String(total)).replace(',','.'))||0;
  const change=method==='DINHEIRO'?Math.max(0,tenderedNumber-total):0;

  const customerDisplaySnapshot=useMemo(()=>({
    currency,
    storeName:store?.tradeName||store?.name||'ADEGA PRO',
    storeLogoUrl:store?.logoUrl,
    items:cart.map(line=>({
      name:line.product.name,
      quantity:line.quantity,
      unitPrice:line.product.salePrice,
      lineTotal:line.product.salePrice*line.quantity
    })),
    subtotal,
    discount,
    total:cart.length>0?total:Number(lastReceipt?.total||0),
    status:(cart.length>0?'OPEN':lastReceipt?'COMPLETED':'WAITING') as 'WAITING'|'OPEN'|'COMPLETED'
  }),[cart,discount,lastReceipt,store,subtotal,total,currency]);

  useEffect(()=>{
    const publish=()=>publishCustomerDisplay({...customerDisplaySnapshot,updatedAt:Date.now()});
    publish();
    const timer=window.setInterval(publish,1_500);
    return()=>window.clearInterval(timer);
  },[customerDisplaySnapshot]);

  const add=(p:Product)=>{
    if(!p.isCombo&&p.currentStock<=0){setError(`${p.name}: produto sem estoque.`);return;}
    const inCart=cart.find(x=>x.product.id===p.id)?.quantity||0;
    if(!p.isCombo&&inCart>=p.currentStock){setError(`${p.name}: estoque disponível ${p.currentStock} un.`);return;}
    setCart(prev=>{
      const hit=prev.find(x=>x.product.id===p.id);
      return hit?prev.map(x=>x.product.id===p.id?{...x,quantity:x.quantity+1}:x):[...prev,{product:p,quantity:1}];
    });
    setError('');
  };
  const qty=(id:string,d:number)=>{
    const line=cart.find(x=>x.product.id===id);
    if(line&&d>0&&!line.product.isCombo&&line.quantity>=line.product.currentStock){
      setError(`${line.product.name}: estoque disponível ${line.product.currentStock} un.`);
      return;
    }
    setCart(prev=>prev.map(x=>x.product.id===id?{...x,quantity:Math.max(0,x.quantity+d)}:x).filter(x=>x.quantity>0));
    setError('');
  };

  const openCash=async()=>{
    const reg=registers.find(r=>r.id===selectedRegisterId)||registers.find(r=>r.status==='FECHADO')||registers[0];
    if(!reg){setError('Nenhum caixa disponível para abertura.');return;}
    const amount=Number(String(openingBalance||'0').replace(',','.'));
    if(!Number.isFinite(amount)||amount<0){setError('Saldo inicial inválido.');return;}
    setBusy(true);setError('');
    try{
      await productionDb.openCashSession(reg.id,currentUser.id,amount);
      await onSessionUpdated();
      setMessage('Caixa aberto. PDV pronto para venda.');
    }catch(e:any){setError(e?.message||'Não foi possível abrir o caixa.');}
    finally{setBusy(false);}
  };

  const finalize=async()=>{
    if(busy)return;
    if(!currentSession){setError('Abra o caixa antes de finalizar a venda.');return;}
    if(cart.length===0||total<=0)return;
    const normalizedDiscount=Math.round(discount*100)/100;
    const normalizedSubtotal=Math.round(subtotal*100)/100;
    if(normalizedDiscount<0||normalizedDiscount>normalizedSubtotal){setError('Desconto inválido. O desconto não pode superar o subtotal.');return;}
    if(method==='DINHEIRO'&&(!Number.isFinite(tenderedNumber)||tenderedNumber+0.001<total)){setError('Valor recebido em dinheiro é menor que o total da venda.');return;}
    if(method==='FIADO'&&!customerId){setError('Selecione um cliente para registrar venda fiada.');return;}
    if(method==='PIX'&&currency!=='BRL'){setError('PIX só está disponível em BRL.');return;}
    if(method==='PIX'&&pixStatus!=='PAID'){setError('Confirme o PIX como PAGO antes de finalizar a venda.');return;}

    const paymentAmount=method==='DINHEIRO'?tenderedNumber:total;
    const paymentChange=method==='DINHEIRO'?change:0;

    // The database calculates the sale total from item-level discounts.
    // Allocate the cart discount across lines so UI total, payment and RPC total are identical.
    let remainingDiscountCents=Math.round(normalizedDiscount*100);
    const saleItems=cart.map(l=>{
      const lineGrossCents=Math.round(l.product.salePrice*l.quantity*100);
      const lineDiscountCents=Math.min(remainingDiscountCents,lineGrossCents);
      remainingDiscountCents-=lineDiscountCents;
      return {product_id:l.product.id,quantity:l.quantity,discount:lineDiscountCents/100};
    });
    if(remainingDiscountCents!==0){setError('Não foi possível distribuir o desconto entre os itens. Revise a venda.');return;}

    const checkoutFingerprint=JSON.stringify({cashSessionId:currentSession.id,customerId:customerId||null,items:saleItems,payments:[{method,amount:paymentAmount,change:paymentChange}],surcharge:0});
    if(checkoutIdRef.current?.fingerprint!==checkoutFingerprint) checkoutIdRef.current={fingerprint:checkoutFingerprint,id:crypto.randomUUID()};
    if(typeof navigator!=='undefined' && !navigator.onLine){
      if(method!=='DINHEIRO'||customerId){setError('Offline: somente rascunho de dinheiro sem cliente. PIX, cartão e fiado exigem conexão.');return;}
      const scope=offlineScopeRef.current;
      if(!scope||!currentSession.cashRegisterId){setError('Identificação prévia da loja e caixa indisponível.');return;}
      setBusy(true);setError('');setMessage('');
      try{
        await recordContingencyDraft({
          id:checkoutIdRef.current.id,tenantId:scope.tenantId,storeId:scope.storeId,
          operatorId:currentUser.id,cashRegisterId:currentSession.cashRegisterId,
          cashSessionId:currentSession.id,createdAt:new Date().toISOString(),
          kind:'SALE_DRAFT',status:'PENDING',payload:{
            cash_session_id:currentSession.id,idempotency_key:checkoutIdRef.current.id,
            customer_id:null,items:saleItems,payments:[{method:'DINHEIRO',amount:paymentAmount,change_amount:paymentChange,provider:'MANUAL'}],surcharge:0
          }
        });
        setMessage('Rascunho salvo no computador. VENDA NÃO FINALIZADA: aguarda conferência e sincronização online. Não repita a operação.');
      }catch(e:any){setError(e?.name==='ConstraintError'?'Esta operação já foi registrada localmente. Não repita.':e?.message||'Falha ao salvar rascunho offline.');}
      finally{setBusy(false);}
      return;
    }
    setBusy(true);setError('');setMessage('');
    try{
      const id=await productionDb.finalizeSale({
        cash_session_id:currentSession.id,
        customer_id:customerId||null,
        idempotency_key:checkoutIdRef.current.id,
        items:saleItems,
        payments:[{
          method,
          amount:paymentAmount,
          change_amount:paymentChange,
          provider:method==='PIX'?'MANUAL_PIX':currency==='BRL'&&(method==='DEBITO'||method==='CREDITO')?'CARD_TERMINAL':'MANUAL'
        }],
        surcharge:0
      });
      setLastReceipt({
        id,total,subtotal,discount,method,amount:paymentAmount,change:paymentChange,
        createdAt:new Date().toISOString(),
        customer:selectedCustomer?.name||'Cliente Final',
        items:cart.map(l=>({name:l.product.name,quantity:l.quantity,unit:l.product.salePrice,total:l.product.salePrice*l.quantity}))
      });
      checkoutIdRef.current=null;
      setMessage('Venda finalizada com sucesso.');
      setCart([]);setCustomerId('');setCustomerQuery('');setDiscount(0);setTendered('');setMethod('DINHEIRO');setPixStatus('PENDING');
      await load();
    }catch(e:any){
      const raw=String(e?.message||'Venda não concluída.');
      const stockMatch=raw.match(/insufficient stock for component ([0-9a-f-]{36})/i);
      if(stockMatch){
        await load();
        const p=products.find(x=>x.id===stockMatch[1]);
        setError(p?`${p.name}: estoque insuficiente. Disponível no último saldo: ${p.currentStock} un. Atualize o carrinho e tente novamente.`:'Estoque insuficiente para concluir a venda. Os saldos foram atualizados.');
      }else setError(raw);
    }
    finally{setBusy(false);}
  };

  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='F12'){e.preventDefault();searchRef.current?.focus();}
      else if(e.key==='F8'){e.preventDefault();searchRef.current?.focus();}
      else if(e.key==='F9'){e.preventDefault();if(!busy&&cart.length>0)void finalize();}
      else if(e.key==='F10'&&lastReceipt){e.preventDefault();window.print();}
    };
    window.addEventListener('keydown',onKey);
    return()=>window.removeEventListener('keydown',onKey);
  },[cart,busy,lastReceipt,total,tendered,method,currentSession,customerId]);

  const integrationProviders=[
    {id:'IFOOD',label:'iFood'},
    {id:'ASAAS',label:'Asaas'},
    {id:'PAGSEGURO',label:'PagSeguro'},
    {id:'MERCADO_PAGO',label:'Mercado Pago'},
    {id:'CARD_TERMINAL',label:'SmartPOS / TEF'},
    {id:'FISCAL',label:'Fiscal'}
  ];
  const integrationStatus=(provider:string)=>{
    const cfg=integrationConfigs.find(x=>String(x.provider).toUpperCase()===provider);
    if(!cfg)return {label:'NÃO CONFIG.',online:false,active:false};
    const test=String(cfg.last_test_status||'').toUpperCase();
    const online=Boolean(cfg.enabled)&&(test.includes('OK')||test.includes('SUCCESS')||test.includes('CONNECTED'));
    if(online)return {label:'ONLINE',online:true,active:true};
    if(cfg.enabled)return {label:'ATIVO',online:false,active:true};
    return {label:'OFFLINE',online:false,active:false};
  };

  useEffect(()=>{
    const open=()=>setMiniPdvOpen(true);
    window.addEventListener('adega:open-mini-pdv',open as EventListener);
    return()=>window.removeEventListener('adega:open-mini-pdv',open as EventListener);
  },[]);

  const addQuickProduct=(product:Product,quantity:number)=>{
    if(quantity<=0)return;
    const inCart=cart.find(x=>x.product.id===product.id)?.quantity||0;
    if(!product.isCombo&&product.currentStock<=0){setError(`${product.name}: produto sem estoque.`);return;}
    if(!product.isCombo&&inCart+quantity>product.currentStock){setError(`${product.name}: solicitado ${inCart+quantity}, disponível ${product.currentStock} un.`);return;}
    setCart(prev=>{
      const hit=prev.find(x=>x.product.id===product.id);
      return hit
        ? prev.map(x=>x.product.id===product.id?{...x,quantity:x.quantity+quantity}:x)
        : [...prev,{product,quantity}];
    });
    setError('');
  };

  const selectPayment=async(id:PayMethod)=>{if(id==='CREDITO'){setCardOpen(true);return;}if(id==='PIX'){if(currency!=='BRL')return;if(!pixConfig?.enabled||!pixConfig?.pix_key){setError('PIX não configurado. Cadastre em Integrações & Pagamentos.');return;}setMethod(id);setPixStatus('PENDING');try{setPixQr(await QRCode.toDataURL(pixConfig.pix_key,{width:320,margin:2}));setPixOpen(true);}catch{setError('Não foi possível gerar o QR Code PIX.');}}else{setMethod(id);setPixStatus('PENDING');}};
  const paymentButton=(id:PayMethod,label:string,Icon:any)=>(
    <button onClick={()=>void selectPayment(id)} className={`flex-1 min-w-[82px] h-11 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition-all ${method===id?'bg-amber-400 border-amber-300 text-neutral-950':'bg-[#10151b] border-neutral-700 text-neutral-200 hover:border-neutral-500'}`}>
      <Icon size={15}/>{label}
    </button>
  );

  return <>
    <QuickSaleModal
      isOpen={miniPdvOpen}
      onClose={()=>setMiniPdvOpen(false)}
      onAddToCart={(product,quantity)=>addQuickProduct(product,quantity)}
      onAddAndCheckout={(product,quantity)=>{addQuickProduct(product,quantity);setMiniPdvOpen(false);}}
      products={products}
      currentCartCount={cart.reduce((sum,line)=>sum+line.quantity,0)}
      currentCartTotal={subtotal}
    />
    {cardOpen&&<div className="fixed inset-0 z-[96] bg-black/80 backdrop-blur-sm grid place-items-center p-4"><div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#0d1217] p-5 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><div className="text-[10px] uppercase tracking-wider text-amber-400 font-black">{t("Pagamento no cartão")}</div><h2 className="text-xl font-black mt-1">{money(total)}</h2><p className="text-xs text-neutral-500 mt-1">{t("Selecione como o cliente vai pagar na máquina.")}</p></div><button onClick={()=>setCardOpen(false)} className="text-neutral-400 hover:text-white"><X size={20}/></button></div><div className="grid grid-cols-2 gap-3 mt-5"><button onClick={()=>{setMethod('DEBITO');setCardOpen(false);}} className="h-20 rounded-2xl border border-neutral-700 bg-neutral-950 hover:border-amber-400 flex flex-col items-center justify-center gap-2 font-black"><CreditCard size={22}/><span>{t("Débito")}</span></button><button onClick={()=>{setMethod('CREDITO');setCardOpen(false);}} className="h-20 rounded-2xl border border-neutral-700 bg-neutral-950 hover:border-amber-400 flex flex-col items-center justify-center gap-2 font-black"><CreditCard size={22}/><span>{t("Crédito")}</span></button></div><button onClick={()=>setCardOpen(false)} className="mt-3 w-full h-11 rounded-xl border border-neutral-700 text-xs font-black">{t('Cancelar')}</button></div></div>}
    {pixOpen&&<div className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm grid place-items-center p-4"><div className="w-full max-w-lg rounded-2xl border border-amber-500/40 bg-[#0d1217] p-5 shadow-2xl"><div className="flex justify-between items-start"><div><div className="text-[10px] uppercase tracking-wider text-amber-400 font-black">{t("Pagamento PIX manual")}</div><h2 className="text-xl font-black mt-1">{money(total)}</h2><p className="text-xs text-neutral-500">{pixConfig?.merchant_name||store?.tradeName||'Loja'}</p></div><button onClick={()=>setPixOpen(false)}><X size={20}/></button></div><div className="mt-4 bg-white rounded-2xl p-3 w-fit mx-auto">{pixQr&&<img src={pixQr} alt="QR Code PIX" className="w-[260px] h-[260px]"/>}</div><div className="mt-3 p-3 rounded-xl bg-neutral-950 border border-neutral-800 text-center"><div className="text-[9px] text-neutral-500">CHAVE PIX</div><div className="text-xs font-mono break-all mt-1">{pixConfig?.pix_key}</div></div><div className="grid grid-cols-3 gap-2 mt-4"><button onClick={()=>setPixStatus('PENDING')} className={`py-3 rounded-xl border font-black text-xs ${pixStatus==='PENDING'?'bg-amber-500 text-black border-amber-400':'border-neutral-700'}`}>{t("PENDENTE")}</button><button onClick={()=>{setPixStatus('CANCELLED');setPixOpen(false);}} className={`py-3 rounded-xl border font-black text-xs ${pixStatus==='CANCELLED'?'bg-rose-600 border-rose-500':'border-neutral-700'}`}>{t("CANCELADO")}</button><button onClick={()=>setPixStatus('PAID')} className={`py-3 rounded-xl border font-black text-xs ${pixStatus==='PAID'?'bg-emerald-600 border-emerald-500':'border-neutral-700'}`}>{t("PAGO")}</button></div><button disabled={pixStatus!=='PAID'||busy} onClick={()=>{setPixOpen(false);void finalize();}} className="mt-3 w-full py-3 rounded-xl bg-emerald-500 disabled:bg-neutral-800 disabled:text-neutral-600 text-neutral-950 font-black">{t('Finalizar venda')}</button><p className="text-[9px] text-neutral-600 text-center mt-2">{t("Confirmação manual pelo operador. O sistema não consulta o banco.")}</p></div></div>}
    <div className="flex-1 min-h-0 bg-[#070b0f] text-white overflow-hidden flex flex-col">
    {!currentSession&&<div className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-[2px] grid place-items-center p-4">
      <div className="w-full max-w-[520px] rounded-2xl border border-amber-400 bg-[#0d1217] shadow-[0_28px_90px_rgba(0,0,0,.65)] p-5 sm:p-6">
        <div className="flex justify-end"><button onClick={()=>onNavigate('dashboard')} className="text-neutral-400 hover:text-white"><X size={20}/></button></div>
        <div className="mx-auto w-14 h-14 rounded-full bg-amber-400/10 text-amber-400 grid place-items-center"><WalletCards size={28}/></div>
        <h2 className="text-center text-2xl font-black mt-3">{t('Abrir Caixa')}</h2>
        <p className="text-center text-xs text-neutral-400 mt-1">{t("Para iniciar as vendas, abra o caixa informando os dados abaixo.")}</p>

        <label className="block mt-5 text-xs text-neutral-300">{t("Operador")}
          <div className="mt-1.5 h-12 rounded-xl border border-neutral-700 bg-[#0a0e12] px-4 flex items-center gap-3">
            <UserRound size={17} className="text-neutral-400"/><span className="font-bold">{currentUser.name}</span>
          </div>
        </label>
        <label className="block mt-3 text-xs text-neutral-300">{t("Caixa")}
          <div className="relative mt-1.5">
            <StoreIcon size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400"/>
            <select value={selectedRegisterId} onChange={e=>setSelectedRegisterId(e.target.value)} className="w-full h-12 rounded-xl border border-neutral-700 bg-[#0a0e12] pl-11 pr-4 text-sm font-bold outline-none focus:border-amber-400">
              {registers.map(r=><option key={r.id} value={r.id}>{r.number} - {r.name}</option>)}
            </select>
          </div>
        </label>
        <label className="block mt-3 text-xs text-neutral-300">{t("Valor inicial do caixa")}
          <div className="mt-1.5 h-12 rounded-xl border border-neutral-700 bg-[#0a0e12] flex items-center">
            <span className="px-4 text-sm font-black">{currencyLabel}</span>
            <input value={openingBalance} onChange={e=>setOpeningBalance(e.target.value)} inputMode="decimal" className="flex-1 h-full bg-transparent outline-none text-sm font-bold"/>
          </div>
        </label>
        <div className="mt-4 p-3 rounded-xl border border-neutral-800 bg-neutral-900/60 flex gap-3 text-[11px] leading-relaxed text-neutral-400">
          <span className="w-5 h-5 shrink-0 rounded-full border border-amber-400 text-amber-400 grid place-items-center font-black">i</span>
          <span>{t("Ao abrir o caixa, você poderá iniciar as vendas normalmente e o sistema registrará toda a movimentação desta sessão.")}</span>
        </div>
        {error&&<div className="mt-3 p-3 rounded-xl border border-rose-800 bg-rose-950/40 text-rose-300 text-xs">{error}</div>}
        <div className="grid grid-cols-2 gap-3 mt-5">
          <button onClick={()=>onNavigate('dashboard')} className="h-11 rounded-xl border border-neutral-700 bg-[#0b0f13] font-black text-sm">{t("Cancelar")}</button>
          <button disabled={busy||registers.length===0} onClick={()=>void openCash()} className="h-11 rounded-xl bg-amber-400 text-neutral-950 font-black text-sm disabled:bg-neutral-800 disabled:text-neutral-500">{busy?t("Abrindo..."):t("▶ Abrir caixa e iniciar PDV")}</button>
        </div>
      </div>
    </div>}

    <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(350px,27%)] overflow-y-auto xl:overflow-hidden">
      <section className="min-w-0 p-3 sm:p-4 xl:overflow-y-auto border-r border-neutral-800/80">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500"/>
            <input ref={searchRef} autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Buscar produtos (código, nome, marca...)')} className="w-full h-12 bg-[#10151b] border border-neutral-700 rounded-xl pl-11 pr-16 text-sm outline-none focus:border-amber-400"/>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-black text-neutral-500 border border-neutral-700 rounded px-2 py-1">F12</span>
          </div>
          <button onClick={()=>searchRef.current?.focus()} className="hidden md:flex h-12 px-5 rounded-xl border border-neutral-700 bg-[#10151b] items-center gap-2 text-xs font-black hover:border-amber-400/60"><ScanLine size={17}/>{t("Escanear Código (F8)")}</button>
        </div>

        {error&&currentSession&&<div className="mt-3 p-3 rounded-xl border border-rose-800 bg-rose-950/40 text-rose-300 text-xs">{error}</div>}
        {message&&<div className="mt-3 p-3 rounded-xl border border-emerald-800 bg-emerald-950/30 text-emerald-300 text-xs">{message}</div>}

        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
          <button onClick={()=>setShowIntegrations(v=>!v)} className="shrink-0 h-9 px-3 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 flex items-center gap-2 text-[10px] font-black"><Cable size={13}/>{t("Integrações")}</button>
          {showIntegrations&&integrationProviders.filter(x=>currency==='BRL'||!['ASAAS','PAGSEGURO','MERCADO_PAGO','CARD_TERMINAL','FISCAL'].includes(x.id)).map(p=>{const s=integrationStatus(p.id);return <button key={p.id} onClick={()=>onNavigate('integrations')} className={`shrink-0 h-9 px-3 rounded-lg border flex items-center gap-2 text-[9px] font-black ${s.online?'border-emerald-700/60 bg-emerald-950/30 text-emerald-300':s.active?'border-amber-700/60 bg-amber-950/30 text-amber-300':'border-neutral-800 bg-neutral-900 text-neutral-500'}`}>{s.online?<Wifi size={12}/>:<WifiOff size={12}/>}<span>{p.label}</span><span className="opacity-70">{s.label}</span></button>})}
        </div>

        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          <button onClick={()=>setSelectedCategory('ALL')} className={`shrink-0 px-5 h-11 rounded-xl border text-xs font-black ${selectedCategory==='ALL'?'bg-amber-400 border-amber-300 text-neutral-950':'bg-[#10151b] border-neutral-700 text-neutral-200'}`}>{t("Todos")}</button>
          {categories.map(cat=><button key={cat.id} onClick={()=>setSelectedCategory(cat.id)} className={`shrink-0 px-5 h-11 rounded-xl border text-xs font-bold ${selectedCategory===cat.id?'bg-amber-400 border-amber-300 text-neutral-950':'bg-[#10151b] border-neutral-700 text-neutral-200'}`}>{cat.name}</button>)}
        </div>

        <div className="mt-3 flex flex-wrap gap-2 items-center text-xs">
          <label className="flex items-center gap-1 text-neutral-400">{t("Ordenar")+" "} <select aria-label={t("Ordenar produtos")} value={sortBy} onChange={e=>setSortBy(e.target.value)} className="bg-[#10151b] border border-neutral-700 rounded-lg px-2 py-2 text-white"><option value="name">{t("Nome A–Z")}</option><option value="price_asc">{t("Menor preço")}</option><option value="price_desc">{t("Maior preço")}</option></select></label>
          <label className="flex items-center gap-1 text-neutral-400">{t("Marca")+" "} <select aria-label={t("Filtrar marca")} value={brandFilter} onChange={e=>setBrandFilter(e.target.value)} className="bg-[#10151b] border border-neutral-700 rounded-lg px-2 py-2 text-white"><option value="ALL">{t("Todas")}</option>{[...new Set(products.map(p=>p.brand).filter(Boolean))].sort().map(b=><option key={b} value={b}>{b}</option>)}</select></label>
          <label className="flex items-center gap-1 text-neutral-400">{t("Estoque")+" "} <select aria-label={t("Filtrar estoque")} value={stockFilter} onChange={e=>setStockFilter(e.target.value)} className="bg-[#10151b] border border-neutral-700 rounded-lg px-2 py-2 text-white"><option value="ALL">{t("Todos")}</option><option value="IN_STOCK">{t("Disponível")}</option><option value="LOW">{t("Baixo (até 5)")}</option></select></label>
          <label className="flex items-center gap-1 text-neutral-400">{t("Preço")+" "} <select aria-label={t("Filtrar preço")} value={priceFilter} onChange={e=>setPriceFilter(e.target.value)} className="bg-[#10151b] border border-neutral-700 rounded-lg px-2 py-2 text-white"><option value="ALL">{t("Todos")}</option><option value="UNDER_20">{t("Até R$ 20").replace('R$', currencyLabel)}</option><option value="20_50">{currencyLabel} 20–50</option><option value="OVER_50">{t("Acima de R$ 50").replace('R$', currencyLabel)}</option></select></label>
          <div className="ml-auto flex rounded-lg border border-neutral-700 overflow-hidden"><button onClick={()=>setProductView('grid')} className={`px-3 py-2 ${productView==='grid'?'bg-amber-400 text-black':'bg-[#10151b]'}`}>{t("▦ Grade")}</button><button onClick={()=>setProductView('list')} className={`px-3 py-2 ${productView==='list'?'bg-amber-400 text-black':'bg-[#10151b]'}`}>{t("☷ Lista")}</button></div>
        </div>
        <div className={`mt-3 grid gap-2 ${productView==='list'?'grid-cols-1 sm:grid-cols-2':'grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5'}`}>

          {visibleProducts.map(p=>{
            const unavailable=!p.isCombo&&p.currentStock<=0;
            return <div key={p.id} className={`rounded-xl bg-[#0d1217] border border-neutral-800 overflow-hidden ${unavailable?'opacity-40':''}`}>
              <button disabled={unavailable} onClick={()=>add(p)} className="w-full text-left flex items-center min-h-[116px]">
                <div className="w-[70px] h-[112px] shrink-0 bg-[#0b0f13] grid place-items-center overflow-hidden">
                  {p.imageUrl?<img src={p.imageUrl} alt={p.name} className="w-full h-full object-contain p-1.5" loading="lazy"/>:<Package size={34} className="text-neutral-700"/>}
                </div>
                <div className="p-2 min-w-0 flex-1">
                  <div className="text-xs font-semibold leading-tight min-h-[2rem] line-clamp-2">{p.name}</div>
                  <div className="text-[10px] text-neutral-400 mt-1 truncate">{p.packageSize||p.brand||p.sku||'Produto cadastrado'}</div>
                  <div className={`text-[10px] mt-1 ${!p.isCombo&&p.currentStock<=5?'text-rose-400':'text-neutral-500'}`}>{p.isCombo?'Combo':`Estoque: ${p.currentStock}`}</div>
                  <div className="mt-2 flex items-center justify-between gap-1">
                    <span className="text-sm font-black text-amber-400">{money(p.salePrice)}</span>
                    <span className="w-8 h-8 shrink-0 rounded-lg bg-amber-400 text-neutral-950 grid place-items-center"><Plus size={17} strokeWidth={3}/></span>
                  </div>
                </div>
              </button>
            </div>
          })}
        </div>
      </section>

      <aside className="bg-[#0a0e12] xl:overflow-y-auto p-3 sm:p-4 flex flex-col gap-3">
        <section className="rounded-xl border border-neutral-800 bg-[#0d1217] p-3">
          <button type="button" onClick={()=>setCustomerExpanded(v=>!v)} className="w-full flex items-center justify-between text-left"><h2 className="text-sm font-black">{t("Cliente")+" "} <span className="text-neutral-500 font-normal">{t("(Opcional)")}</span></h2><span className="text-xs text-amber-400">{customerExpanded?t("Ocultar"):t("Selecionar")}</span></button>
          {customerExpanded&&<div className="relative mt-2">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"/>
            <input value={customerQuery} onFocus={()=>setShowCustomerResults(true)} onChange={e=>{setCustomerQuery(e.target.value);setShowCustomerResults(true)}} placeholder={t('Buscar cliente por nome, telefone ou CPF...')} className="w-full h-10 bg-[#11171d] border border-neutral-700 rounded-lg pl-9 pr-3 text-xs outline-none focus:border-amber-400"/>
            {showCustomerResults&&customerQuery&&<div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-neutral-700 bg-[#0c1116] shadow-2xl overflow-hidden">
              {filteredCustomers.map(c=><button key={c.id} onClick={()=>{setCustomerId(c.id);setCustomerQuery(c.name);setShowCustomerResults(false)}} className="w-full p-3 text-left hover:bg-neutral-800 border-b border-neutral-800 last:border-b-0"><div className="text-xs font-bold">{c.name}</div><div className="text-[10px] text-neutral-500">{c.phone||c.whatsapp||c.cpf||'Sem contato'}</div></button>)}
            </div>}
          </div>}
          <div className="mt-2 p-2.5 rounded-lg border border-neutral-800 bg-[#0a0f14] flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-neutral-800 grid place-items-center"><UserRound size={18}/></div>
            <div className="min-w-0 flex-1"><div className="text-xs font-black truncate">{selectedCustomer?.name||'+ Cliente Final'}</div><div className="text-[10px] text-neutral-500 truncate">{selectedCustomer?(selectedCustomer.cpf||selectedCustomer.phone||'Cliente cadastrado'):t("Consumidor não identificado")}</div></div>
            {selectedCustomer&&<button onClick={()=>{setCustomerId('');setCustomerQuery('')}} className="px-3 py-1.5 rounded-lg border border-neutral-700 text-[10px] font-black">{t("Trocar")}</button>}
          </div>
        </section>

        <section className="rounded-xl border border-neutral-700 bg-[#101820] p-4 flex-1 flex flex-col min-h-[500px]">
          <div className="flex items-center justify-between"><h2 className="text-sm font-black">{t('Carrinho de Vendas')} <span className="text-neutral-400 font-normal">({cart.reduce((s,l)=>s+l.quantity,0)} itens)</span></h2><button onClick={()=>setCart([])} className="px-2.5 py-1.5 rounded-lg border border-neutral-700 text-[10px] font-black flex items-center gap-1"><Trash2 size={12}/>{t('Limpar')}</button></div>
          <div className="mt-3 divide-y divide-neutral-800 min-h-[90px] flex-1 max-h-[40vh] overflow-y-auto">
            {cart.length===0?<div className="py-10 text-center text-neutral-600 text-xs">{t("Adicione produtos ao carrinho.")}</div>:cart.map(l=><div key={l.product.id} className="py-2 flex items-center gap-2">
              <div className="w-10 h-10 rounded-lg bg-neutral-950 border border-neutral-800 overflow-hidden shrink-0">{l.product.imageUrl?<img src={l.product.imageUrl} alt="" className="w-full h-full object-contain p-1"/>:<Package size={18} className="m-2.5 text-neutral-700"/>}</div>
              <div className="min-w-0 flex-1"><div className="text-xs font-semibold truncate">{l.product.name}</div><div className="text-[10px] text-amber-400 font-bold">{money(l.product.salePrice)}</div></div>
              <div className="flex items-center"><button onClick={()=>qty(l.product.id,-1)} className="w-7 h-7 rounded-l-lg border border-neutral-700 bg-[#11171d] grid place-items-center"><Minus size={11}/></button><span className="w-8 h-7 border-y border-neutral-700 grid place-items-center text-xs font-black">{l.quantity}</span><button onClick={()=>qty(l.product.id,1)} className="w-7 h-7 rounded-r-lg border border-neutral-700 bg-[#11171d] grid place-items-center"><Plus size={11}/></button></div>
              <div className="w-20 text-right text-xs font-black">{money(l.product.salePrice*l.quantity)}</div>
              <button onClick={()=>setCart(x=>x.filter(i=>i.product.id!==l.product.id))} className="text-rose-500"><Trash2 size={13}/></button>
            </div>)}
          </div>

          <div className="mt-3 pt-3 border-t border-neutral-700 space-y-2 text-xs">
            <div className="flex justify-between text-neutral-300"><span>{t("Subtotal (")}{cart.reduce((s,l)=>s+l.quantity,0)} itens)</span><span>{money(subtotal)}</span></div>
            <div className="flex justify-between text-neutral-300"><span>{t('Desconto')}</span><span>{money(discount)}</span></div>
            <div className="flex justify-between items-end pt-2"><span className="text-lg font-black">{t("Total")}</span><span className="text-2xl font-black text-amber-400">{money(total)}</span></div>
          </div>

          
          <label className="block mt-3 text-xs text-neutral-400">{t('Desconto (R$)').replace('R$', currencyLabel)}<input aria-label={t('Desconto') + ' (' + currencyLabel + ')'} type="number" min="0" max={subtotal} step="0.01" value={discount||''} onChange={e=>setDiscount(Math.max(0,Math.min(subtotal,Number(e.target.value)||0)))} className="mt-1 w-full h-10 rounded-lg border border-neutral-700 bg-[#11171d] px-3 text-xs outline-none focus:border-amber-400"/></label>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={()=>void selectPayment('DINHEIRO')} className={`col-span-2 rounded-lg border p-3 text-xs font-bold ${method==='DINHEIRO'?'bg-emerald-800 border-emerald-400':'border-neutral-700'}`}><Banknote size={17} className="mx-auto mb-1"/>{t("Dinheiro")}</button>
            <button onClick={()=>setCardOpen(true)} className={`rounded-lg border p-2 text-xs font-bold ${method==='DEBITO'||method==='CREDITO'?'bg-blue-800 border-blue-400':'border-neutral-700'}`}><CreditCard size={17} className="mx-auto mb-1"/>{t("Cartão")}</button>
            {currency==='BRL'&&<button onClick={()=>void selectPayment('PIX')} className={`rounded-lg border p-2 text-xs font-bold ${method==='PIX'?'bg-cyan-800 border-cyan-400':'border-neutral-700'}`}><QrCode size={17} className="mx-auto mb-1"/>PIX</button>}
          </div>
          {method==='DINHEIRO'&&<label className="block mt-2 text-xs text-neutral-400">{t("Valor recebido")}<input value={tendered} onChange={e=>setTendered(e.target.value)} inputMode="decimal" placeholder={money(total)} className="mt-1 w-full h-9 rounded-lg border border-neutral-700 bg-[#10151b] px-3 text-white"/>{tendered&&<span className="block mt-1 text-emerald-400">{t("Troco:")+" "} {money(change)}</span>}</label>}
          <button disabled={busy||cart.length===0||!currentSession} onClick={()=>void finalize()} className="mt-3 w-full h-14 rounded-xl bg-amber-400 text-neutral-950 font-black text-sm disabled:bg-neutral-800 disabled:text-neutral-500 flex items-center justify-center gap-2"><CheckCircle2 size={18}/>{busy?t('PROCESSANDO...'):t('Finalizar Venda (F9)')}</button>
        </section>

        <section className="rounded-xl border border-neutral-800 bg-[#0d1217] p-3">
          <div className="flex items-center justify-between gap-2"><button type="button" onClick={()=>setReceiptExpanded(v=>!v)} className="text-sm font-black">{t("Cupom / Comprovante")+" "} {receiptExpanded?'▴':'▾'}</button><div className="flex gap-2"><span className="px-2 py-1 rounded-lg bg-emerald-950/60 border border-emerald-800 text-emerald-400 text-[9px] font-black">{t("+ Pré-visualização")}</span><button disabled={!lastReceipt} onClick={()=>window.print()} className="px-2 py-1 rounded-lg border border-neutral-700 text-[9px] font-black flex items-center gap-1 disabled:opacity-40"><Printer size={11}/>{t("Imprimir (F10)")}</button></div></div>
          {receiptExpanded&&(lastReceipt?<div className="mt-3 rounded-lg border border-dashed border-neutral-500 p-3 text-[10px]">
            <div className="flex justify-between gap-3"><div><b className="text-xs">ADEGA PRO</b><div>{store?.tradeName||store?.name||'Loja'}</div><div>CNPJ: {store?.cnpj||'—'}</div><div>{store?.address||''}</div></div><div className="text-right"><b>{t("CUPOM NÃO FISCAL")}</b><div>{new Date(lastReceipt.createdAt).toLocaleString('pt-BR')}</div><div>{t("Operador:")+" "} {currentUser.name}</div><div>{t("Caixa:")+" "} {currentSession?.cashRegisterNumber||'—'}</div></div></div>
            <div className="grid grid-cols-[1fr_35px_55px_65px] gap-1 mt-3 pb-1 border-b border-neutral-700 font-black"><span>{t("Item")}</span><span className="text-right">{t("Qtd")}</span><span className="text-right">{t("Unit.")}</span><span className="text-right">{t("Total")}</span></div>
            {lastReceipt.items.map((it:any,i:number)=><div key={i} className="grid grid-cols-[1fr_35px_55px_65px] gap-1 py-0.5"><span className="truncate">{it.name}</span><span className="text-right">{it.quantity}</span><span className="text-right">{Number(it.unit).toFixed(2)}</span><span className="text-right">{Number(it.total).toFixed(2)}</span></div>)}
            <div className="flex justify-between mt-2 pt-2 border-t border-neutral-700 text-base font-black"><span>{t("Total")}</span><span>{money(lastReceipt.total)}</span></div>
          </div>:<div className="mt-3 rounded-lg border border-dashed border-neutral-800 p-5 text-center text-[10px] text-neutral-600">{t("O comprovante aparecerá aqui após finalizar a venda.")}</div>)}
        </section>
      </aside>
    </div>
    <footer className="hidden xl:flex h-12 border-t border-neutral-800 bg-[#080d12] px-4 items-center gap-6 text-xs"><span className="text-emerald-400 font-bold">{t("● PDV Online")}</span><span>{t("Caixa:")+" "} {currentSession ? `ABERTO #${currentSession.cashRegisterNumber||"—"}` : t("FECHADO")}</span><span>{t("Operador:")+" "} {currentUser.name}</span><span className="ml-auto">{t('F8 Escanear · F9 Finalizar · F10 Imprimir')}</span></footer>
  </div>
  </>;
};
