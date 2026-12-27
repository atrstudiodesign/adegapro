export const partnerIntegrationRequirements = [
 {id:'TECNOSIGN',name:'TecnoSign',category:'Certificação digital',documentation:'https://tecnospeed.com.br/tecnosign/',summary:'Pedido, emissão e renovação de certificado A1 pelo parceiro.',requirements:['Credenciamento da ATR como software house','Contrato comercial e credenciais de API','Fluxo de validação do titular e armazenamento protegido do certificado','Emissor fiscal separado, configuração tributária e homologação SEFAZ'],boundary:'Certificado não é autorização de nota fiscal; nenhuma NFe/NFCe pode ser emitida por este conector.'},
 {id:'STONE_CONNECT',name:'Stone Connect',category:'Pagamento na maquininha',documentation:'https://devcenter.stone.com.br/connect-visao-geral',summary:'Pedido no POS e confirmação via webhook Pagar.me / Stone.',requirements:['Credenciamento do parceiro e do estabelecimento','Conta/terminal Stone compatível e credencial backend','Associação imutável entre loja, venda, pedido e transação','Homologação do pagamento, duplicidade, estorno e webhook autenticado'],boundary:'O Adega não envia valores à maquininha ou reconhece pagamento automático antes da homologação.'},
 {id:'TEFWAY',name:'Tefway',category:'TEF multiadquirente',documentation:'https://tefway.com.br/o-que-fazemos/',summary:'TEF com terminal e várias adquirentes conforme contrato e ambiente homologado.',requirements:['Contrato técnico/comercial e disponibilização da documentação privada','Terminal/pinpad e ambiente homologado (Desktop quando exigido)','Canal seguro entre PDV e integradora; sem URL local arbitrária no navegador','Homologação de débito, crédito, cancelamento e conciliação'],boundary:'O PDV web permanece com lançamento manual de pagamento externo; nenhum PIN ou dado de cartão é coletado.'},
 {id:'YZY',name:'YZY',category:'Conciliação e recebíveis',documentation:'https://www.yzydigital.com.br/parceiros',summary:'Conciliação e antecipação de recebíveis em parceria com a instituição.',requirements:['Contrato do parceiro e credenciamento do lojista','Acesso oficial à API de conciliação, se liberado','Vínculo de recebíveis por identificador verificável, não apenas valor','Taxas/valor líquido mostrados e aceite explícito do lojista para qualquer antecipação'],boundary:'Sem acesso a recebíveis reais e sem antecipação automática; nenhum contrato ou operação financeira foi iniciado.'}
] as const;
export type PartnerId=typeof partnerIntegrationRequirements[number]['id'];
// No frontend settable readiness flag or credentials. Existing manual configuration,
// locally checked items and documentation are not evidence of homologation.
export function partnerReadiness(provider:PartnerId) {
 const item=partnerIntegrationRequirements.find(p=>p.id===provider);
 return item?{status:'HOMOLOGATION_REQUIRED' as const,enabled:false,requirements:item.requirements}:null;
}
export function partnerChecklistText(provider:PartnerId,reviewed:number[]) {
 const item=partnerIntegrationRequirements.find(p=>p.id===provider);
 if(!item)throw new Error('Parceiro desconhecido.');
 return [item.name+' · '+item.category,'Estado: NÃO HOMOLOGADO','Revisão preparatória (não constitui conexão):',...item.requirements.map((r,i)=>(reviewed.includes(i)?'[x] ':'[ ] ')+r),'',item.boundary,'Documentação: '+item.documentation].join('\n');
}
