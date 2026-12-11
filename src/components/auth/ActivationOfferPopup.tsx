import { useEffect, useRef } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { ACTIVATION_WHATSAPP, isActivationOpen } from './activationOffer';

export function ActivationOfferPopup({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); previous?.focus(); };
  }, []);

  return <dialog ref={ref} aria-labelledby="activation-offer-title" aria-describedby="activation-offer-details"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    className="m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-amber-500/40 bg-neutral-950 p-0 text-white shadow-2xl backdrop:bg-black/80">
    <div className="relative bg-gradient-to-br from-amber-950/50 to-neutral-950 px-5 py-6 sm:px-8 sm:py-8">
      <button type="button" onClick={onClose} autoFocus aria-label="Fechar oferta"
        className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-neutral-900 text-neutral-200 hover:bg-neutral-800 focus-visible:outline-amber-400"><X size={20}/></button>
      <img src="/adega-pro-brand.svg" alt="Adega Pro" width="210" height="47" className="mb-4 max-w-[72%]"/>
      <p className="text-xs font-bold uppercase tracking-wider text-amber-300">Só hoje, 11/12 · Primeiros 30 clientes</p>
      <h2 id="activation-offer-title" className="mt-2 text-4xl font-black leading-tight sm:text-5xl">30 dias grátis</h2>
      <div id="activation-offer-details" className="mt-3 space-y-3 text-sm text-neutral-200">
        <p>Ative hoje. Pagamento promocional de <strong className="text-amber-300">R$ 29,90 no 60º dia*</strong> após a ativação.</p>
        <p>Para novos clientes até as 23h59 (Brasília) de 11/12, ou até completar 30 ativações somadas na campanha. A solicitação não reserva vaga; a equipe confirma as condições antes da adesão.</p>
      </div>
      <a href={ACTIVATION_WHATSAPP} target="_blank" rel="noopener noreferrer"
        onClick={event => { if (!isActivationOpen()) { event.preventDefault(); onClose(); } }}
        className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 py-3 text-center text-sm font-black text-neutral-950 hover:bg-amber-300 focus-visible:outline-offset-4">
        QUERO ATIVAR MEUS 30 DIAS <ArrowRight size={17} aria-hidden="true"/>
      </a>
      <p className="mt-3 text-xs leading-relaxed text-neutral-300">* Equivalentes aproximados: € 4,83 e US$ 5,21 (<a className="underline" href="https://dadosabertos.bcb.gov.br/dataset/taxas-de-cambio-todos-os-boletins-diarios" target="_blank" rel="noopener noreferrer">PTAX</a>, 11/12); Kz 4.774,76 (<a className="underline" href="https://bancosol.ao/?lang=pt" target="_blank" rel="noopener noreferrer">Banco Sol</a>, 08/12). O câmbio varia; não é valor fixo de cobrança.</p>
    </div>
  </dialog>;
}
