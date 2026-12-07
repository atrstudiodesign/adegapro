# Moeda operacional no Adega Pro

A empresa escolhe BRL, EUR ou USD ao se cadastrar. A escolha vale para todas as suas lojas: estoques são locais, mas o catálogo, o preço e os combos são compartilhados entre lojas da mesma empresa. O código é obrigatório, vem do banco, e a troca após o cadastro é bloqueada pelo banco. Registros de empresas existentes não são convertidos nem regravados; continuam em BRL. Idioma e cotações de referência nunca alteram os valores.

- Em EUR ou USD, venda com dinheiro ou registre o pagamento por cartão realizado externamente. O Adega não aciona a maquininha, não cobra, não converte e não emite NFC-e nesses mercados. PIX não pode ser criado, alterado ou usado para receber fiado fora de BRL.
- Caixa, PDV, preços, estoque, financeiro e relatórios usam a moeda da empresa. Os CSVs que exportam valores levam o código da moeda. A impressão do PDV e o visor do cliente exibem a mesma unidade.
- A página pública de comprovantes continua restrita aos recibos locais do modo demonstração. Não se criou acesso público novo a vendas reais.
- Preços da assinatura do serviço, ofertas comerciais brasileiras e comissões ATR continuam separados da moeda operacional.
- Para uma empresa existente operar numa nova moeda, crie uma empresa separada. Não mude só o símbolo nem importe um catálogo de outra moeda sem um processo de migração e revisão dos preços.

## Publicação

Valide a migração em uma base de teste antes de produzir vendas. O seletor internacional só aparece se o banco retornar os códigos permitidos. Para contas internacionais, o primeiro acesso deve usar uma versão web/desktop/PWA já atualizada: versões anteriores só conhecem BRL. A migração e o deploy não substituem um teste de abertura, venda, estorno e fechamento com empresas BRL, EUR e USD separadas.
