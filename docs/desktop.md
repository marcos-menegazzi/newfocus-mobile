# NewFocus Desktop (Windows e Linux)

O app desktop usa o mesmo código Vue do celular, dentro do [Tauri 2](https://tauri.app). Ele substitui o app Electron antigo.

## O que muda em relação ao celular

| | Celular | Desktop |
|---|---|---|
| Banco | `@capacitor-community/sqlite` | SQLite do Rust (`src-tauri/src/db.rs`) |
| HTTP (SOAP, ReceitaWS) | `CapacitorHttp` | `@tauri-apps/plugin-http` com TLS do sistema |
| Impressão do pedido | Cupom 57 mm | Folha A4 |
| PDFs do servidor (DANFE, boleto) | Abre no leitor do aparelho | Abre no navegador padrão |
| Módulo de OS | Disponível | Indisponível: login de usuário OS é recusado |
| Localização da visita | GPS | Sempre `0,0` |
| Botão direito | — | Sem menu de contexto |

O código específico do desktop fica em `src/platform/` e atrás de `ehDesktop()`.

## Pré-requisitos

- Node 22 e Rust stable (`rustup`).
- Linux: `sudo apt install libwebkit2gtk-4.1-dev librsvg2-dev patchelf build-essential libssl-dev libxdo-dev`.
- Windows: Visual Studio Build Tools (C++) e WebView2. O WebView2 já vem no Windows 10/11 atualizado; o instalador baixa se faltar.

## Comandos

```bash
npm run desktop:dev     # app em desenvolvimento, com recarga do Vite (porta 5173)
npm run desktop:build   # instaladores em src-tauri/target/release/bundle/
cargo test --manifest-path src-tauri/Cargo.toml   # testes do banco em Rust
```

O `desktop:dev` precisa da porta 5173 livre: feche outro `npm run dev` antes.

O instalador do Windows (NSIS, x64) é gerado no próprio Windows ou pelo GitHub Actions: workflow **Desktop (Tauri)**, por execução manual ou por tag `desktop-v*`. O Linux gera `.deb` e AppImage.

## Onde ficam os dados

| | Linux | Windows |
|---|---|---|
| Banco (`newfocus.db`) | `~/.local/share/br.com.newfocus.desktop/` | `%LOCALAPPDATA%\br.com.newfocus.desktop\` |
| PDFs gerados | `~/.cache/br.com.newfocus.desktop/pdf/` | `%LOCALAPPDATA%\br.com.newfocus.desktop\pdf\` |

Sair da conta apaga o banco e os PDFs.

## Troca do app Electron pelo novo

Os dados do app Electron **não são importados**. Antes de instalar o novo app, o vendedor precisa **sincronizar todos os pedidos no app antigo**. No app novo, ele faz login e uma sincronização completa.

## Observações

- **TLS:** o webservice SOAP dos clientes (IIS) só aceita TLS 1.2 com cifras CBC. Por isso o plugin HTTP usa `native-tls` (OpenSSL compilado junto no Linux, SChannel no Windows) em vez do rustls padrão. Veja `src-tauri/Cargo.toml`.
- **Instalador sem assinatura:** sem certificado de assinatura de código, o Windows SmartScreen avisa na primeira execução ("Mais informações" → "Executar assim mesmo").
- **Instância única:** abrir o app de novo traz a janela existente para frente.
