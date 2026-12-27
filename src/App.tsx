import { OperatingMoneyProvider } from './i18n/OperatingMoney';
import type { OperatingCurrency } from './i18n/marketMoney';
import React, { useState, useEffect } from 'react';
import { initializeOfflineJournal } from './services/initializeOfflineJournal';
import { db } from './services/db';
import { User, CashSession } from './types';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';

// Views
import { PosScreen } from './components/pos/PosScreen';
import { ProductionPosScreen } from './components/pos/ProductionPosScreen';
import { DashboardView } from './components/dashboard/DashboardView';
import { ProductionDashboardView } from './components/dashboard/ProductionDashboardView';
import { CashierMiniDashView } from './components/dashboard/CashierMiniDashView';
import { ProductionCashierMiniDashView } from './components/dashboard/ProductionCashierMiniDashView';
import { ProductsView } from './components/products/ProductsView';
import { CategoriesView } from './components/categories/CategoriesView';
import { CombosView } from './components/combos/CombosView';
import { ProductionCombosView } from './components/combos/ProductionCombosView';
import { StockView } from './components/stock/StockView';
import { ProductionStockView } from './components/stock/ProductionStockView';
import { InventoryView } from './components/inventory/InventoryView';
import { ProductionInventoryView } from './components/inventory/ProductionInventoryView';
import { CashView } from './components/cash/CashView';
import { ProductionCashView } from './components/cash/ProductionCashView';
import { SalesHistoryView } from './components/sales/SalesHistoryView';
import { ProductionSalesHistoryView } from './components/sales/ProductionSalesHistoryView';
import { PurchasesView } from './components/purchases/PurchasesView';
import { ProductionPurchasesView } from './components/purchases/ProductionPurchasesView';
import { SuppliersView } from './components/suppliers/SuppliersView';
import { FinanceView } from './components/finance/FinanceView';
import { ProductionFinanceView } from './components/finance/ProductionFinanceView';
import { CustomersView } from './components/customers/CustomersView';
import { ProductionCustomersView } from './components/customers/ProductionCustomersView';
import { EmployeesView } from './components/employees/EmployeesView';
import { ProductionEmployeesView } from './components/employees/ProductionEmployeesView';
import { ReportsView } from './components/reports/ReportsView';
import { ProductionReportsView } from './components/reports/ProductionReportsView';
import { AuditView } from './components/audit/AuditView';
import { ProductionAuditView } from './components/audit/ProductionAuditView';
import { IntegrationsView } from './components/integrations/IntegrationsView';
import { ProductionIntegrationsView } from './components/integrations/ProductionIntegrationsView';
import { SettingsView } from './components/settings/SettingsView';
import { StoreProfileView } from './components/store/StoreProfileView';
import { SupportView } from './components/support/SupportView';
import { DigitalReceiptView } from './components/receipt/DigitalReceiptView';
import { LoginScreen } from './components/auth/LoginScreen';
import { ProductionOperatorLock } from './components/auth/ProductionOperatorLock';
import { CommercialAccessGate } from './components/auth/CommercialAccessGate';
import { SaasAccessScreen } from './components/auth/SaasAccessScreen';
import { AppMode, getAppMode, setAppMode } from './services/appMode';
import { supabase } from './services/supabase';
import { completePendingOnboarding } from './services/directOnboarding';
import { LegalConsentGate } from './components/legal/LegalConsentGate';
import { LegalCenter } from './components/legal/LegalCenter';
import { LegalDocKey } from './legal/legalDocuments';
import { ProductionModuleGuard } from './components/common/ProductionModuleGuard';
import { productionDb } from './services/productionDb';
import { PlatformAdminAccessScreen } from './components/admin/PlatformAdminAccessScreen';
import { ReleaseUpdateModal } from './components/common/ReleaseUpdateModal';
import { PartnerPortalScreen } from './components/partner/PartnerPortalScreen';
import { ProductionHrView } from './components/hr/ProductionHrView';
import { CustomerDisplayView } from './components/pos/CustomerDisplayView';
import { getDesktopModule, isDesktopRuntime } from './services/desktopWindows';

export default function App() {
  useEffect(() => {
    void initializeOfflineJournal().catch(error => {
      console.warn('Armazenamento de contingência indisponível:', error);
    });
  }, []);
  const desktopModule = getDesktopModule();
  const [currentTab, setCurrentTab] = useState<string>(() =>
    desktopModule && desktopModule !== 'customer-display' ? desktopModule : 'dashboard'
  );
  const [currentUser, setCurrentUser] = useState<User>(db.getCurrentUser());
  const [currentSession, setCurrentSession] = useState<CashSession | undefined>(db.getCurrentSession());
  const [receiptHashId, setReceiptHashId] = useState<string | null>(() => {
    const path = window.location.pathname;
    if (path.startsWith('/comprovante/')) return decodeURIComponent(path.slice('/comprovante/'.length));
    const hash = window.location.hash;
    return hash.startsWith('#/comprovante/') ? decodeURIComponent(hash.replace('#/comprovante/', '')) : null;
  });
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [appMode, setCurrentAppMode] = useState<AppMode>(() => getAppMode());
  const [saasReady, setSaasReady] = useState(false);
  const [onboardingError,setOnboardingError] = useState(false);
  const [saasAuthenticated, setSaasAuthenticated] = useState(false);
  const [operatingContext, setOperatingContext] = useState<{storeId: string; currency: OperatingCurrency} | null>(null);
  const [operatingCurrencyError, setOperatingCurrencyError] = useState(false);
  const [operatingReload, retryOperatingCurrency] = useState(0);
  useEffect(() => {
    if (!saasAuthenticated || appMode !== 'PRODUCTION') { setOperatingContext(null); return; }
    let generation = 0;
    const load = () => {
      const id = ++generation;
      setOperatingContext(null);
      setOperatingCurrencyError(false);
      void productionDb.getOperatingCurrency()
        .then(result => { if (id === generation) setOperatingContext(result); })
        .catch(() => { if (id === generation) setOperatingCurrencyError(true); });
    };
    const changeStore = () => {
      setCurrentSession(undefined);
      setIsLocked(true);
      load();
    };
    load();
    window.addEventListener('adega-pro-store-change', changeStore);
    return () => {
      generation++;
      window.removeEventListener('adega-pro-store-change', changeStore);
    };
  }, [saasAuthenticated, appMode, operatingReload]);

  const [passwordRecovery, setPasswordRecovery] = useState(() => {
    const typeInQuery = new URLSearchParams(window.location.search).get('type');
    const typeInHash = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type');
    return typeInQuery === 'recovery' || typeInHash === 'recovery';
  });
  const [demoAccessGranted, setDemoAccessGranted] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileDockOpen, setMobileDockOpen] = useState(false);
  const [legalCleared, setLegalCleared] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey>('terms_of_use');
  const [saasEntryView, setSaasEntryView] = useState<'LANDING' | 'LOGIN' | 'REGISTER'>(() =>
    window.location.pathname === '/cadastro' ? 'REGISTER' :
    window.location.pathname === '/entrar' ? 'LOGIN' :
    isDesktopRuntime() && !desktopModule ? 'LOGIN' :
    'LANDING'
  );
  const [commercialCleared, setCommercialCleared] = useState(false);
  const [trialEndsAt,setTrialEndsAt] = useState<string|undefined>();
  useEffect(()=>{
    if(!commercialCleared || !trialEndsAt) return;
    const at=Date.parse(trialEndsAt);
    if(!Number.isFinite(at)) return;
    let timer:number|undefined;
    const check=()=>{
      window.clearTimeout(timer);
      if(Date.now()>=at){setCommercialCleared(false);setIsLocked(true);return;}
      timer=window.setTimeout(check,Math.min(at-Date.now(),2_147_483_647));
    };
    check();
    window.addEventListener('focus',check);
    return()=>{window.clearTimeout(timer);window.removeEventListener('focus',check);};
  },[commercialCleared,trialEndsAt]);
  const [featureAccess,setFeatureAccess]=useState<Record<string,boolean>>({});
  const [platformAdminRoute, setPlatformAdminRoute] = useState(() =>
    window.location.pathname === '/atr-control' || window.location.hash === '#/atr-control'
  );
  const [partnerRoute,setPartnerRoute]=useState(()=>window.location.pathname.startsWith('/vendedor'));

  useEffect(() => {
    let mounted = true;
    let bootstrapComplete = false;
    const requireDesktopAccountLogin = isDesktopRuntime() && !desktopModule && !passwordRecovery;

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;

      // The Windows main window always starts at the company account gate.
      // Operator PIN is an internal second layer and must never replace account login.
      if (requireDesktopAccountLogin) {
        if (data.session) {
          const { error } = await supabase.auth.signOut({ scope: 'local' });
          if (error) console.error('Falha ao limpar a sessão local do Windows:', error);
        }
        if (!mounted) return;
        window.history.replaceState({}, '', '/entrar');
        setSaasEntryView('LOGIN');
        setSaasAuthenticated(false);
        setDemoAccessGranted(false);
        setLegalCleared(false);
        setCommercialCleared(false);
        setIsLocked(false);
        bootstrapComplete = true;
        setSaasReady(true);
        return;
      }

      const hasSession = Boolean(data.session);
      if (data.session && !passwordRecovery) {
        try { await completePendingOnboarding(data.session.user); }
        catch { if (mounted) { setOnboardingError(true); setSaasReady(true); } return; }
      }
      if (!mounted) return;
      setSaasAuthenticated(hasSession);
      if (hasSession) {
        setAppMode('PRODUCTION');
        setCurrentAppMode('PRODUCTION');
        setLegalCleared(false);
        setCommercialCleared(false);
        setIsLocked(true);
      }
      bootstrapComplete = true;
      setSaasReady(true);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (!bootstrapComplete) return;
      const hasSession = Boolean(session);
      if (session && event === 'SIGNED_IN') {
        // Avoid executing a Supabase request inside its Auth listener lock.
        window.setTimeout(() => {
          void completePendingOnboarding(session.user).then(() => {
            if (!mounted) return;
            setSaasAuthenticated(true);
            setOnboardingError(false);
          }).catch(() => { if (mounted) setOnboardingError(true); });
        },0);
        return;
      }
      setSaasAuthenticated(hasSession);
      if (!hasSession) { setLegalCleared(false); setCommercialCleared(false); }
      if (!hasSession && appMode === 'PRODUCTION') {
        setSaasReady(true);
      }
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(()=>{const relock=()=>{setCurrentSession(undefined);setIsLocked(true);};window.addEventListener('adega-pro-operator-session-invalid',relock);return()=>window.removeEventListener('adega-pro-operator-session-invalid',relock);},[]);

  // Clean public/admin routes. Legacy hash URLs are redirected to their slash equivalents.
  useEffect(() => {
    const syncRoute = () => {
      const { pathname, hash } = window.location;

      if (hash === '#/atr-control') {
        window.history.replaceState({}, '', '/atr-control');
      } else if (hash.startsWith('#/comprovante/')) {
        window.history.replaceState({}, '', hash.replace('#', ''));
      }

      const path = window.location.pathname;
      setPlatformAdminRoute(path === '/atr-control');
      setPartnerRoute(path.startsWith('/vendedor'));
      setReceiptHashId(path.startsWith('/comprovante/')
        ? decodeURIComponent(path.slice('/comprovante/'.length))
        : null);
    };

    syncRoute();
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const handleSessionUpdated = async () => {
    if (appMode === 'PRODUCTION') {
      try {
        setCurrentSession(await productionDb.getCurrentCashSession());
      } catch {
        setCurrentSession(undefined);
      }
      return;
    }
    setCurrentSession(db.getCurrentSession());
  };

  const handleModeChange = (mode: AppMode) => {
    setAppMode(mode);
    setCurrentAppMode(mode);
    setCurrentTab('dashboard');
  };

  const handleUserChanged = (user: User) => {
    setCurrentUser(user);
    if (user.role === 'CAIXA') {
      const allowedCaixaTabs = ['pos', 'minidash', 'products', 'sales', 'cash'];
      if (!allowedCaixaTabs.includes(currentTab)) {
        setCurrentTab('pos');
      }
    }
  };

  useEffect(()=>{
    if(appMode!=='PRODUCTION'||!saasAuthenticated){setFeatureAccess({});return;}
    void productionDb.getTenantFeatures().then(setFeatureAccess).catch(()=>setFeatureAccess({}));
  },[appMode,saasAuthenticated,isLocked]);

  useEffect(() => {
    if (!mobileDockOpen) return;
    const timer = window.setTimeout(() => setMobileDockOpen(false), 5000);
    return () => window.clearTimeout(timer);
  }, [mobileDockOpen, currentTab]);

  useEffect(()=>{
    if(appMode!=='PRODUCTION') return;
    // Mini PDV is a presentation mode of the licensed PDV, not a separate billable module.
    // Do not bounce back to dashboard when legacy tenant feature maps do not include "minidash".
    if(currentTab==='minidash'){
      if(featureAccess.pos===false) setCurrentTab('dashboard');
      return;
    }
    if(featureAccess[currentTab]===false) setCurrentTab('dashboard');
  },[appMode,featureAccess,currentTab]);

  // Enforce access control: Caixa only sees PDV, produtos, vendas do dia, mini dash e caixa
  useEffect(() => {
    if (currentUser.role === 'CAIXA') {
      const allowedCaixaTabs = ['pos', 'minidash', 'products', 'sales', 'cash'];
      if (!allowedCaixaTabs.includes(currentTab)) {
        setCurrentTab('pos');
      }
    }
  }, [currentUser.role, currentTab]);

  if (desktopModule === 'customer-display') {
    return <CustomerDisplayView />;
  }

  if (platformAdminRoute) {
    // ATR Control is a separate control plane. It must never render the tenant
    // application or inherit tenant navigation/feature state.
    return <PlatformAdminAccessScreen />;
  }

  if (partnerRoute) {
    return <PartnerPortalScreen />;
  }

  if (onboardingError) {
    return <main className="min-h-screen grid place-items-center bg-neutral-950 text-white p-6" role="alert">
      <section className="max-w-sm space-y-4"><h1 className="font-black">Cadastro ainda não concluído</h1><p>Não foi possível confirmar a empresa. Nenhuma cobrança foi criada.</p>
      <button className="btn-primary" onClick={()=>window.location.reload()}>Tentar novamente</button>
      <button className="block text-amber-300" onClick={()=>void supabase.auth.signOut().then(()=>window.location.replace('/entrar'))}>Sair da conta</button></section>
    </main>;
  }

  if (!saasReady) {
    return (
      <div className="min-h-screen bg-neutral-950 text-white grid place-items-center">
        <div className="text-center">
          <img src="/adega-pro-mark.svg" alt="Adega Pro" className="w-14 h-14 rounded-2xl mx-auto mb-4 border border-amber-500/30" />
          <div className="font-black">ADEGA <span className="text-amber-400">PRO</span></div>
          <div className="text-xs text-neutral-500 mt-1">Preparando ambiente seguro...</div>
        </div>
      </div>
    );
  }

  if (passwordRecovery) {
    return (
      <SaasAccessScreen
        initialView="RESET_PASSWORD"
        onDemo={() => undefined}
        onAuthenticated={() => {
          setPasswordRecovery(false);
          setAppMode('PRODUCTION');
          setCurrentAppMode('PRODUCTION');
          setSaasAuthenticated(true);
          setDemoAccessGranted(false);
          setCommercialCleared(false);
          setLegalCleared(false);
          setIsLocked(true);
        }}
      />
    );
  }

  if (!saasAuthenticated && !demoAccessGranted && !receiptHashId) {
    return (
      <SaasAccessScreen
        initialView={saasEntryView}
        onDemo={() => {
          setAppMode('DEMO');
          setCurrentAppMode('DEMO');
          setDemoAccessGranted(true);
          setIsLocked(false);
          setCurrentTab('dashboard');
          setSaasEntryView('LANDING');
        }}
        onAuthenticated={() => {
          setAppMode('PRODUCTION');
          setCurrentAppMode('PRODUCTION');
          setSaasAuthenticated(true);
          setDemoAccessGranted(false);
          setCommercialCleared(false);
          setIsLocked(true);
        }}
      />
    );
  }

  if (saasAuthenticated && appMode === 'PRODUCTION' && !legalCleared && !receiptHashId) {
    return <LegalConsentGate onAccepted={() => setLegalCleared(true)} />;
  }

  if (saasAuthenticated && appMode === 'PRODUCTION' && legalCleared && !commercialCleared && !receiptHashId) {
    return <CommercialAccessGate onAllowed={expiry => { setTrialEndsAt(expiry); setCommercialCleared(true); }} />;
  }

  // If a public customer opens the digital receipt URL
  if (receiptHashId) {
    return (
      <DigitalReceiptView
        receiptId={receiptHashId}
        onBack={() => {
          window.history.pushState({}, '', '/');
          setReceiptHashId(null);
        }}
      />
    );
  }

  // If screen is locked / Frente de Tela do Sistema
  if (isLocked) {
    if (appMode === 'PRODUCTION') {
      return (
        <ProductionOperatorLock
          onLogin={(user) => {
            setCurrentUser(user);
            void productionDb.getCurrentCashSession()
              .then(session => setCurrentSession(session))
              .catch(() => setCurrentSession(undefined));
            setCurrentTab(desktopModule || 'pos');
            setIsLocked(false);
          }}
        />
      );
    }

    return (
      <LoginScreen
        currentSession={currentSession}
        onLogin={(user) => {
          setCurrentUser(user);
          setIsLocked(false);
        }}
      />
    );
  }

  if (appMode === 'PRODUCTION' && !operatingContext) {
    return <main role="status" className="min-h-screen grid place-items-center bg-neutral-950 text-white p-6">
      <div className="space-y-3">
        <p>{operatingCurrencyError ? 'Não foi possível confirmar a moeda da loja. Nenhum valor será exibido até conferir.' : 'Verificando a moeda da loja…'}</p>
        {operatingCurrencyError && <button type="button" className="btn-primary" onClick={() => retryOperatingCurrency(n => n + 1)}>Tentar novamente</button>}
      </div>
    </main>;
  }

  return (
    <OperatingMoneyProvider key={appMode === 'PRODUCTION' ? operatingContext?.storeId : 'demo'} currency={appMode === 'PRODUCTION' ? operatingContext?.currency ?? 'BRL' : 'BRL'}>
    <div className="ap-premium-shell min-h-screen bg-neutral-950 flex flex-col font-sans text-neutral-100 antialiased selection:bg-amber-500 selection:text-neutral-950 relative">
      {appMode === 'DEMO' && (
        <div className="bg-violet-600 text-white text-[11px] font-black tracking-[0.18em] uppercase text-center py-1.5 border-b border-violet-400/30">
          Modo Demonstração · Dados fictícios e isolados · Não altera o banco real
        </div>
      )}
      <ReleaseUpdateModal />

      {/* Universal Top Bar */}
      <Header
        currentTab={currentTab}
        onNavigate={tab => setCurrentTab(tab)}
        currentUser={currentUser}
        onUserChanged={handleUserChanged}
        currentSession={currentSession}
        onLock={() => {
          if (appMode === 'PRODUCTION') void productionDb.revokeOperatorSession();
          setIsLocked(true);
        }}
        onMenuToggle={() => setMobileNavOpen(v => !v)}
        appMode={appMode}
      />

      {/* Main Workspace: Sidebar + Dynamic Module View */}
      <div className="flex-1 flex min-h-0 overflow-visible">
        {/* Hide sidebar when in full-focus POS mode on smaller screens or allow instant collapse */}
        <Sidebar
          currentTab={currentTab}
          onNavigate={tab => setCurrentTab(tab)}
          currentUser={currentUser}
          mobileOpen={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
          appMode={appMode}
          featureAccess={featureAccess}
        />

        <main className="app-content ap-premium-content flex-1 min-w-0 min-h-0 flex flex-col overflow-y-auto overflow-x-hidden bg-neutral-950">
          {currentTab === 'dashboard' && (
            appMode === 'PRODUCTION' ? (
              <ProductionDashboardView onNavigate={tab => setCurrentTab(tab)} />
            ) : (
              <DashboardView
                onNavigate={tab => setCurrentTab(tab)}
                appMode={appMode}
                onChangeMode={handleModeChange}
                onRequestProduction={() => {
                  setAppMode('PRODUCTION');
                  setCurrentAppMode('PRODUCTION');
                  if (saasAuthenticated) {
                    setDemoAccessGranted(false);
                    setLegalCleared(false);
                    setIsLocked(true);
                  } else {
                    setSaasEntryView('REGISTER');
                    setDemoAccessGranted(false);
                    setIsLocked(false);
                    window.history.pushState({}, '', '/cadastro');
                  }
                }}
              />
            )
          )}
          {currentTab === 'minidash' && (appMode === 'PRODUCTION' ? <ProductionCashierMiniDashView onNavigate={tab => setCurrentTab(tab)} /> : <CashierMiniDashView currentUser={currentUser} currentSession={currentSession} onNavigate={tab => setCurrentTab(tab)} />)}
          {currentTab === 'pos' && (
            appMode === 'PRODUCTION' ? (
              <ProductionPosScreen
                currentUser={currentUser}
                currentSession={currentSession}
                onNavigate={tab => setCurrentTab(tab)}
                onSessionUpdated={handleSessionUpdated}
              />
            ) : (
              <PosScreen
                currentUser={currentUser}
                currentSession={currentSession}
                onNavigate={tab => setCurrentTab(tab)}
                onSessionUpdated={handleSessionUpdated}
              />
            )
          )}
          {currentTab === 'sales' && (appMode === 'PRODUCTION' ? <ProductionSalesHistoryView /> : <SalesHistoryView currentUser={currentUser} />)}
          {currentTab === 'products' && <ProductsView appMode={appMode} />}
          {currentTab === 'categories' && <CategoriesView appMode={appMode} />}
          {currentTab === 'combos' && (appMode === 'PRODUCTION' ? <ProductionCombosView /> : <CombosView />)}
          {currentTab === 'stock' && (appMode === 'PRODUCTION' ? <ProductionStockView /> : <StockView />)}
          {currentTab === 'inventory' && (appMode === 'PRODUCTION' ? <ProductionInventoryView /> : <InventoryView />)}
          {currentTab === 'cash' && (
            appMode === 'PRODUCTION' ? (
              <ProductionCashView
                currentUser={currentUser}
                currentSession={currentSession}
                onSessionUpdated={handleSessionUpdated}
              />
            ) : (
              <CashView currentUser={currentUser} onSessionUpdated={handleSessionUpdated} />
            )
          )}
          {currentTab === 'purchases' && (appMode === 'PRODUCTION' ? <ProductionPurchasesView /> : <PurchasesView />)}
          {currentTab === 'finance' && (appMode === 'PRODUCTION' ? <ProductionFinanceView /> : <FinanceView />)}
          {currentTab === 'customers' && (appMode === 'PRODUCTION' ? <ProductionCustomersView currentSession={currentSession} /> : <CustomersView />)}
          {currentTab === 'suppliers' && <SuppliersView appMode={appMode} />}
          {currentTab === 'employees' && (appMode === 'PRODUCTION' ? <ProductionEmployeesView /> : <EmployeesView />)}
          {currentTab === 'hr' && (
            appMode === 'PRODUCTION' ? (
              ['ADMINISTRADOR','GERENTE'].includes(currentUser.role) ? (
                <ProductionHrView />
              ) : (
                <div className="flex-1 grid place-items-center p-6">
                  <div className="max-w-md text-center p-6 rounded-2xl border border-rose-800 bg-rose-950/30">
                    <div className="text-lg font-black text-white">Acesso restrito</div>
                    <p className="text-xs text-neutral-400 mt-2">O RH Interno pode ser acessado somente por Administrador ou Gerente autenticado.</p>
                  </div>
                </div>
              )
            ) : (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-neutral-950">
                <div className="max-w-5xl mx-auto space-y-4">
                  <div className="p-5 rounded-2xl border border-violet-500/30 bg-violet-500/10">
                    <div className="text-[10px] uppercase tracking-[.18em] text-violet-300 font-black">Demonstração protegida</div>
                    <h2 className="text-xl font-black mt-1">RH Interno</h2>
                    <p className="text-xs text-neutral-300 mt-2 leading-relaxed">No modo Demo o módulo pode ser visualizado, mas <b>preencher, salvar, alterar, imprimir holerite, compartilhar ou executar qualquer ação</b> exige uma assinatura ativa do Adega Pro.</p>
                    <button onClick={()=>{
                      setAppMode('PRODUCTION');
                      setCurrentAppMode('PRODUCTION');
                      setSaasEntryView('REGISTER');
                      setDemoAccessGranted(false);
                      setCurrentTab('dashboard');
                      window.history.pushState({}, '', '/cadastro');
                    }} className="mt-4 h-11 px-5 rounded-xl bg-amber-400 text-neutral-950 text-xs font-black">Assinar para liberar o RH</button>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3 opacity-70 pointer-events-none select-none">
                    <div className="p-4 rounded-2xl border border-neutral-800 bg-neutral-900"><div className="text-xs font-black">Contratações</div><div className="text-[10px] text-neutral-500 mt-2">Cadastro de funcionário, modalidade, frequência de pagamento e dados internos.</div></div>
                    <div className="p-4 rounded-2xl border border-neutral-800 bg-neutral-900"><div className="text-xs font-black">Holerites</div><div className="text-[10px] text-neutral-500 mt-2">Pagamentos, adiantamentos, extras, descontos, impressão e compartilhamento.</div></div>
                    <div className="p-4 rounded-2xl border border-neutral-800 bg-neutral-900"><div className="text-xs font-black">Regras internas</div><div className="text-[10px] text-neutral-500 mt-2">Políticas privadas da equipe para Administrador e Gerente.</div></div>
                  </div>
                </div>
              </div>
            )
          )}
          {currentTab === 'reports' && (appMode === 'PRODUCTION' ? <ProductionReportsView /> : <ReportsView />)}
          {currentTab === 'audit' && (appMode === 'PRODUCTION' ? <ProductionAuditView /> : <AuditView />)}
          {currentTab === 'integrations' && (appMode === 'PRODUCTION' ? <ProductionIntegrationsView /> : <IntegrationsView />)}
          {currentTab === 'store-profile' && <StoreProfileView appMode={appMode} />}
          {currentTab === 'settings' && <SettingsView appMode={appMode} />}
          {currentTab === 'support' && <SupportView appMode={appMode} />}
          {currentTab === 'legal' && (
            <LegalCenter
              appMode={appMode}
              active={legalDoc}
              onSelect={setLegalDoc}
              onBack={() => setCurrentTab('dashboard')}
            />
          )}
        </main>
      </div>
      <div className="lg:hidden">
        {!mobileDockOpen && (
          <button
            type="button"
            onClick={() => setMobileDockOpen(true)}
            className="ap-mobile-dock-trigger"
            aria-label="Abrir navegação rápida"
            title="Abrir navegação"
          >
            ☰
          </button>
        )}
        <nav className={`ap-mobile-dock ${mobileDockOpen ? 'is-open' : 'is-collapsed'}`} aria-label="Navegação principal mobile">
          {[
            ['dashboard','⌂','Início'],
            ['pos','🛒','PDV'],
            ['cash','▣','Caixa'],
            ['stock','◇','Estoque'],
            ['__menu','☰','Menu']
          ].map(([id,icon,label])=><button key={id} onClick={()=>{
            if(id==='__menu') setMobileNavOpen(true);
            else setCurrentTab(id);
            setMobileDockOpen(false);
          }} className={currentTab===id?'active':''}><span>{icon}</span><small>{label}</small></button>)}
        </nav>
      </div>
    </div>
    </OperatingMoneyProvider>
  );
}
