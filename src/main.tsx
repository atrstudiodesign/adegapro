import { applyPageSeo } from './seo/applyPageSeo';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { PublicLegalPage } from './components/legal/PublicLegalPage';
import { PublicCatalogPage } from './components/products/PublicCatalogPage';
import { OperatorPinRecoveryPage } from './components/auth/OperatorPinRecoveryPage';
import { LanguageProvider } from './i18n/Language';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

applyPageSeo();
window.addEventListener('popstate', applyPageSeo);

// Register Service Worker for offline POS operations
if (window.location.pathname !== '/catalogo' && window.location.pathname !== '/documentos-legais') registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('[ADEGA PRO SW] Nova versão disponível. Atualizando automaticamente...');
  },
  onOfflineReady() {
    console.log('[ADEGA PRO SW] Interface instalada e pronta. Dados conectados continuam sujeitos à sincronização.');
  },
});

const isOperatorPinRecovery = window.location.pathname === '/recuperar-pin';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>{window.location.pathname === '/documentos-legais' ? <PublicLegalPage/> : window.location.pathname === '/catalogo' ? <PublicCatalogPage/> : isOperatorPinRecovery ? <OperatorPinRecoveryPage /> : <App />}</LanguageProvider>
  </StrictMode>,
);
