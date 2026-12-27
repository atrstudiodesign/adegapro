# Adega Pro — revisão dos recursos Nex (27/12/2026)
Revisão do código main a0da880. Não equivale à homologação operacional de uma loja real.

| Recurso | Evidência Adega | Estado |
| --- | --- | --- |
| Controle de estoque | ProductionStockView, ProductionInventoryView; saldo por loja, lotes/validade, FEFO transacional, alertas | Existente; preservar |
| Cadastro produtos | ProductsView/productionDb; SKU/EAN, unidade comercial, fornecedor, preço, margem, imagem | Existente |
| Cadastro clientes | ProductionCustomersView; fiado, limite, saldo e histórico | Existente |
| Controle de caixa | ProductionCashView; abertura, fechamento, divergências, operador/PIN | Existente |
| Contas a pagar | ProductionFinanceView; contas a pagar/receber, histórico | Existente |
| Relatórios | ProductionReportsView | Existente |
| PDV | ProductionPosScreen; finalização transacional, pagamentos externos, contingência | Existente |
| Etiquetas | Products > ferramentas comerciais: lote 50×42 mm com GTIN-8, GTIN-13 ou UPC-A validado e preço corrente | Implementado, falta medir impressora/leitor físico |
| Catálogo | HTML responsivo compartilhável a partir de produtos explicitamente selecionados, sem dados privados; impressão/PDF | Implementado; publicação e checkout online ainda pendentes |
| Orçamento | Documento não fiscal com quantidades, preços reais, total, referência | Implementado como rascunho exportável; persistência e aceite integrado pendentes |
| Pedidos | Documento preliminar separado da venda; sem reserva de estoque nem expedição | Implementado como rascunho exportável; fila persistente e vínculo transacional ao PDV pendentes |
| Notas fiscais | Registro de compra/NF entrada, cupom não fiscal; fiscal produção exige backend/certificado e homologação | Não anunciar emissão NF-e/NFC-e homologada |

Nex: https://www.nextar.com.br/recurso/pdv ; https://www.nextar.com.br/recurso/controle-de-estoque ; https://www.nextar.com.br/recurso/notas-fiscais

## Segmentos
Bebidas, mercado, cafeteria, padaria, lanchonete/restaurante e hortifruti podem reutilizar cadastro, unidade comercial, lotes/validade, combos e PDV. Vestuário/calçados, maquiagem/cosméticos/suplementos, bijuteria, papelaria, construção, brinquedos e sorvetes reutilizam o núcleo, mas não se afirma suporte específico a grade de cor/tamanho, pesagem de balança, lote/serial regulado, receita/comanda, logística ou fiscal sem homologação. Não renomear Adega.

## Parceiros e arquitetura
- TecnoSign: https://tecnospeed.com.br/tecnosign/ — API de certificados após credenciamento. Certificado A1 protegido no backend/segredo por loja, nunca senha ou arquivo PFX expostos ao navegador. Emitir documentos fiscais exige um emissor separado, dados fiscais corretos e autorização SEFAZ.
- Stone Connect: https://devcenter.stone.com.br/connect-visao-geral — ordem de pagamento criada no servidor, associação tenant/loja/venda/terminal e idempotência. Confirmação apenas pelo provedor oficial; webhook autenticado e conciliação antes de mudar status. Homologação comercial e terminal compatível.
- Tefway: https://tefway.com.br/o-que-fazemos/ — documentação/acesso e terminal/pinpad homologado, possivelmente agente desktop. Nunca disponibilizar proxy arbitrário ou coletar PAN/CVV/PIN.
- YZY: https://www.yzydigital.com.br/parceiros — acesso de parceria e conciliação por IDs oficiais. Qualquer antecipação é decisão explícita do titular depois da exibição das condições; não automatizar contratação/adiantamento.

O catálogo de prontidão e checklist implementados na tela de integrações são deliberadamente não ativos, não alteram as configurações existentes e não recebem segredos. A integração homologada fica bloqueada até entrega oficial de credencial e contratos por parceiro. Não se criam contas, não se enviam pedidos externos nem cobranças, não se emitem notas nem se antecipam recebíveis. Não há alterações de banco, licença ou planos nesta entrega.

## Fase 2: documentos persistentes e catálogo por link
- Banco: histórico privado de orçamento/pedido, sessão de operador + permissão de venda, tenant/loja ativos e licença válida, totais consultados do catálogo pelo servidor. Rascunho → aceite manual → pedido derivado; cancelamento sem alterar estoque, caixa, pagamentos ou notas. Últimos 100 no painel.
- Catálogo: publicação explícita por operador com permissão de editar produtos; link não indexável com token aleatório no fragmento, válido 30 dias, revogável, no máximo 10 ativos e 100 produtos por link. Só nome comercial, nome de produto, marca, apresentação, unidade, preço e moeda. Sem checkout.
- Teste isolado PostgreSQL/PGlite verifica preços, idempotência, estados, isolamento de loja e tenant, sessão, revogação e lista de campos públicos. Nenhum catálogo real foi publicado no teste.
