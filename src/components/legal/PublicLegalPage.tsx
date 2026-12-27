import React,{useState} from 'react';
import {LEGAL_DOCS,type LegalDocKey} from '../../legal/legalDocuments';
import {LegalCenter} from './LegalCenter';

const publicKeys=Object.keys(LEGAL_DOCS).filter(key=>key!=='sales_partner_policy') as LegalDocKey[];
function currentDoc():LegalDocKey{
 const candidate=new URLSearchParams(location.search).get('doc');
 return publicKeys.includes(candidate as LegalDocKey)?candidate as LegalDocKey:'terms_of_use';
}
export function PublicLegalPage(){
 const [active,setActive]=useState<LegalDocKey>(currentDoc);
 return <LegalCenter publicAccess active={active} onSelect={key=>{
  if(!publicKeys.includes(key))return;
  setActive(key);history.replaceState(null,'','/documentos-legais?doc='+encodeURIComponent(key));
  window.scrollTo({top:0,behavior:'auto'});
 }} onBack={()=>{location.assign('/');}}/>;
}
