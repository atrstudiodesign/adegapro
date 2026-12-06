import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { BannerAction, BannerConfig } from './banner-config';

const whatsapp='https://wa.me/5511939026928?text=Ol%C3%A1%2C%20quero%20conhecer%20o%20ADEGA%20PRO.';
export function LandingBanner({banner,preview=false,onAction}:{banner:BannerConfig;preview?:boolean;onAction?:(action:BannerAction)=>void}){
  const cta="inline-flex max-w-full min-h-11 items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 font-black text-sm text-neutral-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white";
  const Title=preview?'h4':'h1';
  return <section className="relative isolate bg-neutral-950 text-white overflow-hidden" aria-label={preview?'Prévia do banner':'Banner ADEGA PRO'}>
    {banner.imageUrl&&<img src={banner.imageUrl} alt="" aria-hidden="true" referrerPolicy="no-referrer" fetchPriority={preview?'auto':'high'} className="pointer-events-none absolute inset-0 -z-20 size-full object-cover" />}
    <div className="pointer-events-none absolute inset-0 -z-10 bg-black/75 md:bg-gradient-to-r md:from-black/95 md:via-black/80 md:to-black/30"/>
    <div className={preview?'relative p-5 sm:p-7':'relative mx-auto w-full max-w-[1440px] px-5 sm:px-10 py-16 sm:py-24 lg:py-32'}>
      {banner.eyebrow&&<p className="text-xs font-black uppercase tracking-widest text-amber-300 break-words">{banner.eyebrow}</p>}
      <Title className={preview?'mt-2 text-2xl font-black leading-tight break-words':'mt-3 max-w-3xl text-3xl sm:text-5xl lg:text-6xl font-black leading-tight break-words'}>{banner.title}</Title>
      {banner.description&&<p className="mt-3 max-w-xl text-sm sm:text-base leading-relaxed text-neutral-100 break-words">{banner.description}</p>}
      {banner.ctaLabel&&<div className="mt-5">{preview?<span className={cta}>{banner.ctaLabel}<ArrowRight size={15} aria-hidden="true"/></span>:
        banner.action==='whatsapp'?<a className={cta} href={whatsapp} target="_blank" rel="noopener noreferrer">{banner.ctaLabel}<ArrowRight size={15} aria-hidden="true"/></a>:
        <button className={cta} type="button" onClick={()=>onAction?.(banner.action)}>{banner.ctaLabel}<ArrowRight size={15} aria-hidden="true"/></button>}</div>}
    </div>
  </section>;
}
