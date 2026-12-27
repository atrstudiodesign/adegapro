# Cadastro direto e oferta de fidelidade — 26/12/2026

- Novo cliente recebe 30 dias de uso do plano padrão depois de confirmar o e-mail e concluir o provisionamento. A transação cria empresa, loja, vínculo, caixa, licença com expiração de 30 dias, registro TRIALING gratuito e registro privado do ensaio. Não cria cobrança, assinatura de provedor ou comissão. Não modifica contratos nem assinaturas existentes.
- A intenção de aderir à fidelidade de 12 meses a R$29,90/mês (R$358,80 total) usa o aceite da oferta comercial separada e registra os valores conhecidos no servidor, **sem** criar obrigação, pagamento automático ou um plano pago. Após o período de teste e aceite do contrato, a contratação continua pelo fluxo comercial existente. Não há checkout automatizado para esta modalidade; precisa de homologação e decisão sobre cobrança. Comissão antiga de R$74,90 não se aplica automaticamente à nova modalidade.
- O identificador de usuário vem do Supabase Auth e o e-mail deve estar confirmado. Dados do formulário persistidos em metadados são apenas campos informativos para concluir o cadastro noutro dispositivo, nunca fonte de permissão, prazo ou preço. Retentativas retornam a mesma loja/empresa; CNPJ fornecido repetido exige suporte; para empresas sem CNPJ, não se afirma que a mesma entidade em várias identidades é detectada.
- O fim de teste bloqueia operações na camada de licença e na sessão do operador, com RLS restritiva adicional para escritas operacionais. Não exclui dados ou impede suporte e leitura. Contrato posterior requer licença ativa. Tabelas legadas não ganham trial retroativamente.
- O PIN temporário usa Supabase Auth e o e-mail verificado do administrador da própria loja. Consulte docs/operator-pin-recovery.md para a configuração obrigatória do Magic Link, envio já existente e variáveis do servidor. Funcionalidade de recuperação permanece desativada até essas etapas e confirmação de entrega; nenhuma dependência Resend adicional.
- Fase comercial em BRL. Equivalentes internacionais e meios de pagamento não devem ser considerados aprovados nem anunciar funcionalidade fiscal. Nenhuma mudança na moeda operacional de uma loja.

## Ordem de lançamento

1. Revisar e homologar a migração de trial em uma base isolada, comparar suas funções com produção, aplicar em produção somente com aprovação específica; verificar privilégios e ausência de alterações em dados existentes.
2. Publicar o frontend/API da branch depois da migração. Verificar URLs públicas e o cadastro em ambiente de teste, não com cliente real. No fluxo autenticado confirmar relógio, reentrada, encerramento e troca de empresa.
3. A recuperação de PIN é uma funcionalidade desabilitada por padrão. Aplicar a sua migração e preparar template Supabase sem alterar o ramo genérico. Habilitar apenas após prova com e-mail autorizado. Nunca enviar PIN ou chave no chat.

## Regressão SQL local

Com PGlite 0.3.14 instalado **em um workspace descartável**, execute `PGLITE_MODULE=/caminho/pglite/dist/index.js node scripts/direct-signup-trial-fixture.mjs`. Não usa projeto real: cria esquema temporário em memória a partir de migrações existentes e executa a migração alvo. Valida usuário confirmado, idempotência, 30 dias, valor zero, fidelidade como solicitação, isolamento, CNPJ repetido, fim da licença, RLS e privilégios. Teste do OTP simulado: `bun test tests/operator-pin-recovery.test.js`. 
