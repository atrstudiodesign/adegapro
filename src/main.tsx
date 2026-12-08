import { applyPageSeo } from './seo/applyPageSeo';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { OperatorPinRecoveryPage } from './components/auth/OperatorPinRecoveryPage';
import { LanguageProvider } from './i18n/Language';
import './index.css';
import { registerSW } from 'virtual:pwa-register';

applyPageSeo();
window.addEventListener('popstate', applyPageSeo);

// Register Service Worker for offline POS operations
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('[ADEGA PRO SW] Nova versão disponível. Atualizando automaticamente...');
  },
  onOfflineReady() {
    console.log('[ADEGA PRO SW] Interface instalada e pronta. Dados conectados continuam sujeitos à sincronização.');
  },
});

const recoveryId = /^#recuperar-pin=([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(window.location.hash)?.[1];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>{recoveryId ? <OperatorPinRecoveryPage recoveryId={recoveryId} /> : <App />}</LanguageProvider>
  </StrictMode>,
);
