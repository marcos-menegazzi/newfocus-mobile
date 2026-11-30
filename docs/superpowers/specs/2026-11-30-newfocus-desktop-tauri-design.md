# NewFocus Desktop (Tauri) — Design

**Data:** 2026-11-30
**Substitui:** o app Electron em `/home/marcosmenegazzi/Develop/newfocus` (Electron 11, jQuery + WebSQL, build `win32-ia32`).
**Base:** este repositório (`newfocus-mobile`, Vue 3 + Vite + Capacitor 8). O mesmo `dist/` roda no desktop dentro do Tauri v2; o mobile continua igual.

## Objetivo

Distribuir o NewFocus para Windows e Linux a partir do mesmo código do mobile, com o mínimo de alteração no código Vue, substituindo o app Electron.

## O que o desktop original faz (Electron)

| Aspecto | Electron (original) | Mobile (este repo) |
|---|---|---|
| UI | Páginas HTML + jQuery/Bootstrap em `www/` | Vue 3 SPA, mesmas telas de pedidos + módulo OS |
| Banco | WebSQL `WebSqlDB3` no perfil do Electron | `@capacitor-community/sqlite` (`newfocus.db`) |
| HTTP/SOAP | `XMLHttpRequest` direto (página em `file://`) | `CapacitorHttp` (fora do CORS) |
| Impressão do pedido | `imprimirA4.js`: PDF **A4** com jsPDF, `doc.save()` (download) | Cupom **57 mm**, aberto pelo FileOpener |
| PDFs do servidor (DANFE, boleto, extrato) | Cordova FileTransfer (não funciona no Electron) | Baixa e abre pelo FileOpener |
| Geolocalização (agenda) | Desligada no código: grava visita com `0,0` | `@capacitor/geolocation`; sem GPS grava `0,0` |
| Câmera | Não tem | Só no módulo OS (despesas/diário) |
| Leitor de código de barras | `cordova.plugins.barcodeScanner` (quebrado no Electron) | Não tem |
| Módulo OS | Não tem | Tem (usuário `snos = 'S'`) |
| Janela | 1024×768, maximizada | — |
| Alvo Windows | 32-bit (`ia32`) | — |

As tabelas `regiao` e `sucata_cliente` e as features recentes do desktop (saldo de sucata, região, estoque, filtro de empresa) já existem no mobile.

## Decisões

1. **Sem migração de dados do Electron.** O usuário sincroniza no app antigo antes de instalar o novo. O Tauri começa com banco vazio, login e carga completa.
2. **Impressão em A4 no desktop.** É um layout novo com os mesmos dados do cupom e quebra de página. O mobile continua em 57 mm.
3. **Desktop só para pedidos.** Login de usuário OS é recusado com mensagem. Câmera e o módulo OS ficam fora do desktop.
4. **Windows 10/11 64-bit** (instalador NSIS x64, WebView2 evergreen por bootstrapper) e **Linux x64** (`.deb` + AppImage).
5. **Geolocalização desligada no desktop**: grava `0,0` sem pedir permissão, como o original.
6. **Layout responsivo para tela larga** (≥ 1024 px, decidido pela largura e não pela plataforma): menu lateral fixo à esquerda em todas as telas, sem barra inferior, conteúdo até `max-w-4xl`, estados de hover para mouse e revisão visual das telas principais em 1280×800. Abaixo de 1024 px nada muda.

## Plugins Capacitor no desktop

No Tauri, `Capacitor.isNativePlatform()` é `false` e `getPlatform()` é `'web'`. O que já é condicionado a "nativo" ou "android" fica inerte sozinho.

| Plugin | Desktop |
|---|---|
| `@capacitor-community/sqlite` + `jeep-sqlite` | **Substituído** por comandos Rust (`rusqlite`, bundled), arquivo em `app_data_dir/newfocus.db` |
| `CapacitorHttp` | **Substituído** por `@tauri-apps/plugin-http` atrás de `src/platform/http.ts` |
| `@capacitor/filesystem` + `file-opener` | **Substituídos** por `@tauri-apps/plugin-fs` + `@tauri-apps/plugin-opener` (PDF local em `$APPCACHE/pdf/`; PDF do servidor abre no navegador) |
| `@capacitor/geolocation` | **Não usado** (decisão 5) |
| `@capacitor/camera` | **Não usado** (decisão 3) |
| `@capacitor/app` (voltar/minimizar) | Inerte (`useBackButton` só age no Android) |
| `@capacitor/status-bar`, `splash-screen` | Inertes (já condicionados a `isNativePlatform`) |

## Ajustes de comportamento no desktop

- `useTeclado`: no desktop não há teclado virtual. Reduzir a altura da janela não pode esconder a barra inferior.
- Link "Fale conosco" (`target="_blank"`) abre no navegador padrão (plugin opener).
- Instância única: abrir o app de novo foca a janela existente, em vez de abrir uma segunda instância no mesmo banco.
- Janela: 1280×800, mínimo 480×600, abre maximizada.

## Fora do escopo

- Auto-update, assinatura de código no Windows (sem ela o SmartScreen avisa na primeira execução) e macOS.
- Importação do banco WebSQL do Electron.
