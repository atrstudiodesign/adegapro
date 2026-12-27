import {productionDb} from './productionDb';
import {supabase} from './supabase';
import type {OperatingCurrency} from '../i18n/marketMoney';

export type CommercialDraft = {id:string;kind:'QUOTE'|'ORDER';status:'DRAFT'|'CONFIRMED'|'CANCELLED';reference:string;store_name:string;currency:OperatingCurrency;
 items:{product_id:string;name:string;unit:string;sku:string;quantity:number;unit_price:number;subtotal:number}[];total:number;created_at:string;updated_at:string;source_quote_id:string|null};
export type CatalogPublication={token:string;count:number;published_at:string;expires_at:string;revoked_at:string|null};
export type PublicCatalog={store_name:string;currency:OperatingCurrency;published_at:string;expires_at:string;items:{name:string;unit:string;brand:string|null;package_size:string|null;sale_price:number}[]};

async function call(name:'commercial_drafts_api'|'shared_catalogs_api', action:string,payload:Record<string,unknown>={}){
 const {storeId}=await productionDb.getContext();
 const token=productionDb.getOperatorToken();
 if(!token)throw new Error('Sessão do operador não encontrada.');
 const {data,error}=await supabase.rpc(name,{p_store:storeId,p_operator_token:token,p_action:action,p_payload:payload});
 if(error)throw error;
 if((await productionDb.getContext()).storeId!==storeId)throw new Error('A loja ativa mudou. Reabra o painel.');
 return data;
}
export const commercialPersistence={
 list:async()=>await call('commercial_drafts_api','LIST') as CommercialDraft[],
 create:async(payload:{request_id:string;kind:'QUOTE'|'ORDER';reference:string;items:{product_id:string;quantity:number}[]})=>await call('commercial_drafts_api','CREATE',payload) as CommercialDraft,
 change:async(action:'CONFIRM'|'CANCEL'|'CONVERT',id:string)=>await call('commercial_drafts_api',action,{id}) as CommercialDraft,
 catalogs:async()=>await call('shared_catalogs_api','LIST') as CatalogPublication[],
 publish:async(payload:{request_id:string;product_ids:string[];consent:true})=>await call('shared_catalogs_api','PUBLISH',payload) as CatalogPublication,
 revoke:async(token:string)=>await call('shared_catalogs_api','REVOKE',{token}) as CatalogPublication
};
export async function readPublicCatalog(token:string) {
 const {data,error}=await supabase.rpc('get_shared_catalog',{p_token:token});
 if(error)throw error;
 return data as PublicCatalog|null;
}
