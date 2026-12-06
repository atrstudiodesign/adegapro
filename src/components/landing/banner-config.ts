const limits = {eyebrow:45,title:100,description:240,ctaLabel:38} as const;
export const bannerActions = ['whatsapp','demo','register'] as const;
export type BannerAction = typeof bannerActions[number];
type BannerText = Record<keyof typeof limits,string>;
export type BannerConfig = BannerText & {enabled:boolean;imageUrl:string;action:BannerAction};

export const defaultBanner:BannerConfig={
  enabled:false,imageUrl:'',eyebrow:'ADEGA PRO',
  title:'Do balcão ao fechamento do caixa',
  description:'PDV, estoque e financeiro para a operação da sua adega.',
  ctaLabel:'Ver demonstração',action:'demo'
};
export const bannerTextLimits=limits;

export function bannerImage(input:unknown):string {
  if(typeof input!=='string'||input.length>2000)return '';
  try {
    const url=new URL(input);
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash)return '';
    if(!/^[a-z0-9]+[.]supabase[.]co$/.test(url.hostname))return '';
    if(!/^\/storage\/v1\/object\/public\/landing-media\/[a-z0-9_./-]+\.(jpe?g|png|webp|avif)$/i.test(url.pathname))return '';
    return url.href;
  } catch { return ''; }
}

export function readBanner(raw:unknown):BannerConfig {
  const row=raw&&typeof raw==='object'?raw as Partial<Record<keyof BannerConfig,unknown>>:{};
  const copy=Object.fromEntries(Object.entries(limits).map(([key,limit])=>{
    const value=row[key as keyof BannerText];
    return [key,typeof value==='string'?value.trim().slice(0,limit):defaultBanner[key as keyof BannerText]];
  })) as BannerText;
  const action=bannerActions.find(a=>a===row.action)??defaultBanner.action;
  return {...copy,enabled:row.enabled===true,imageUrl:bannerImage(row.imageUrl),action};
}

export function canDisplayBanner(banner:BannerConfig):boolean{
  return banner.enabled&&!!banner.imageUrl&&!!banner.title&&!!banner.ctaLabel;
}
