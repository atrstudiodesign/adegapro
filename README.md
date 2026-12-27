# Adega Pro

Sistema de gestão para adegas e conveniências.

## Aplicativo instalável

- **Web/PWA:** execute `bun run build`. Em navegadores compatíveis, o botão **Instalar App** adiciona o ADEGA PRO ao computador ou celular.
- **Desktop:** execute `bun run desktop:dev` durante o desenvolvimento.
- **Windows:** execute `bun run desktop:build:windows` em um ambiente Windows com Rust e WebView2. Os instaladores NSIS (`.exe`) e MSI são gerados em `src-tauri/target/release/bundle/`.

O aplicativo desktop utiliza o mesmo frontend e os mesmos serviços seguros da versão web. A instalação não transforma automaticamente todas as operações de banco em offline; dados pendentes dependem da estratégia de sincronização do módulo correspondente.

## Android (homologação interna)

Projeto em `android/` com Android 6+ (minSdk 23), alvo 36, JDK 17 e Gradle 8.11.1. Execute a partir de android: `gradle :app:lintDebug :app:assembleDebug :app:bundleRelease`. Inicializa a URL oficial HTTPS em Custom Tabs, reutiliza a sessão do navegador e não inclui segredos, dados locais nem cobrança. Ícone: arquivo PWA oficial do repo. CI gera APK debug assinado apenas com chave de teste e AAB release não assinado, com manifestos de hashes. Não distribuir em produção. TWA fullscreen e Play exigem assinatura oficial e verificação de domínio, testes reais e revisão. Guia público: /instalar.html.
