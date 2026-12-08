# Recuperação do PIN pelo Supabase Auth

A conta principal autenticada solicita um código para o e-mail verificado do administrador da própria loja. O projeto do Adega dispara o e-mail via Supabase Auth, com o remetente já configurado. Nenhuma integração Resend adicional é necessária. O código é de uso único, não substitui o PIN do PDV e a autorização do Adega expira em 15 minutos. A validação ocorre no servidor e a sessão gerada pelo OTP é revogada, sem alterar a sessão principal. O novo PIN precisa ser diferente do antigo e do temporário. Nenhuma assinatura, cobrança ou senha é alterada.

## Ativação

1. Confirme o domínio HTTPS oficial e adicione à lista de redirecionamento do Auth a URL exata, por exemplo `https://adegapro.vercel.app/recuperar-pin`.
2. Faça backup do assunto e HTML vigentes de **Magic Link** no projeto Adega. Acrescente apenas o bloco condicional abaixo e mantenha intacto o conteúdo atual no `else`. Não altere os templates de reset de senha, registro ou convite.
3. Valide o SMTP já configurado no Supabase. O servidor padrão sem SMTP próprio pode não entregar a clientes externos. Não ative o recurso até validar a entrega a um e-mail de teste fora da equipe.
4. Aplique a migração, confirme privilégios da função, e configure `PIN_RECOVERY_ORIGIN` se o domínio for outro. Habilite `PIN_RECOVERY_ENABLED=1` apenas no ambiente de teste até homologar as duas etapas, um PIN expirado, um código incorreto, outro cliente e o login normal. Depois promova.
5. Não registre o código, o novo PIN ou os tokens em telemetria.

```html
{{ if eq .RedirectTo "https://adegapro.vercel.app/recuperar-pin" }}
  <h2>Recupere o PIN do operador no Adega Pro</h2>
  <p>Seu PIN temporário é <strong>{{ .Token }}</strong>.</p>
  <p><a href="https://adegapro.vercel.app/recuperar-pin">Abrir recuperação do PIN</a></p>
  <p>O código vale apenas para confirmar a recuperação. Crie um novo PIN depois. Se não foi você, ignore a mensagem.</p>
{{ else }}
  <!-- Mantenha aqui todo o HTML existente do Magic Link. -->
{{ end }}
```

O link do ramo de recuperação deve abrir a tela do Adega sem usar a variável `ConfirmationURL`: isso evita consumir o OTP ao clicar no link. O código não deve aparecer na URL.
