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
npm run desktop:build         # .deb e .exe (Windows) via Docker, em dist-desktop/
npm run desktop:build:local   # build nativo da máquina, em src-tauri/target/release/bundle/
cargo test --manifest-path src-tauri/Cargo.toml   # testes do banco em Rust
```

O `desktop:dev` precisa da porta 5173 livre: feche outro `npm run dev` antes.

### Instaladores pelo Docker (.deb e .exe)

```bash
npm run desktop:build   # roda scripts/build-desktop-docker.sh: gera dist-desktop/NewFocus_<versão>_amd64.deb e NewFocus_<versão>_x64-setup.exe
```

- O `.deb` é compilado no Ubuntu 22.04 e roda no 22.04 ou mais novo (e no Debian 12).
- O `.exe` sai por compilação cruzada (`cargo-xwin` + NSIS) no Ubuntu 24.04, porque o instalador do Tauri exige o NSIS 3.09 ou mais novo.
- Na primeira vez, o `cargo-xwin` baixa o CRT e o SDK do Windows da Microsoft. O download fica no volume `newfocus-xwin`, e as dependências do Rust e do npm também ficam em volumes, então os builds seguintes são rápidos.

Outras opções: o instalador do Windows também pode ser gerado no próprio Windows ou pelo GitHub Actions (workflow **Desktop (Tauri)**, por execução manual ou por tag `desktop-v*`). O `npm run desktop:build:local` gera os instaladores da própria máquina (no Linux, `.deb` e AppImage; no Windows, `.exe`), sem Docker.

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
