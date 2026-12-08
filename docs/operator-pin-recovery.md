# Recuperação de PIN de operador

O administrador entra com a conta principal e escolhe o operador na própria tela bloqueada. Esqueci meu PIN envia um link e um PIN temporário de 8 dígitos exclusivamente ao e-mail verificado da conta. Abra o link no navegador onde está logado, ou entre primeiro na conta do Adega em outra aba do mesmo navegador. O código não vale no PDV e expira em 15 minutos. Depois de confirmá-lo, escolha um PIN diferente do antigo e do temporário. Quando salvo, o novo PIN passa a valer e as sessões daquele operador são revogadas. Nenhuma assinatura ou senha da conta é alterada.

## Ativação

1. Valide a mudança num ambiente isolado. Configure na Vercel `RESEND_API_KEY` (chave restrita de envio do domínio), `PIN_RECOVERY_FROM` (endereço do domínio verificado) e, se o domínio oficial for diferente do padrão, `PIN_RECOVERY_ORIGIN` (origem HTTPS canônica, sem caminho).
2. Confirme que o projeto aponta ao Supabase do Adega. Aplique a migração `20261208025133_operator_pin_recovery` antes de promover o frontend. Ela não altera nenhum PIN existente.
3. Com conta administrativa de teste, confirme o recebimento real, abertura do link, código expirado ou incorreto, uso único, novo PIN e recusa do anterior. Teste também outra empresa e perfil sem acesso administrativo. Não use uma conta ativa de cliente para a homologação.
4. Não registre o corpo da requisição, o código, o grant, tokens ou o PIN em telemetria. Não cole a chave do provedor no Git nem no chat.

Testes rápidos da API: `node --test tests/operator-pin-recovery.test.js`.
