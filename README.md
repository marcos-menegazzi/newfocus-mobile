# NewFocus

Aplicativo de **força de vendas externa** da NewFocus Sistemas. O vendedor consulta clientes, produtos, preços e títulos, monta pedidos **offline** e sincroniza tudo com o ERP do cliente pelo webservice SOAP `NewAgeWebServiceSetup`.

Um único código Vue 3 + TypeScript roda em três plataformas:

| Plataforma | Empacotamento | Identificador |
|---|---|---|
| Android (7.0+, API 24–36) | Capacitor 8 | `com.cordova.newfocus` |
| iOS (15+) | Capacitor 8 | `com.cordova.newfocus` |
| Windows e Linux | Tauri 2 | `br.com.newfocus.desktop` |

A versão 3 substitui o app antigo em Cordova 11 + jQuery + Bootstrap 3 + Vue 2 (no celular) e o app Electron (no desktop). Ela mantém o mesmo bundle id para poder ser instalada por cima do app antigo, e o contrato SOAP com o servidor não mudou.

## Funcionalidades

**Módulo de vendas**

- **Login** no servidor do cliente (endereço, código do cliente, usuário e senha). As regras de bloqueio, limite de crédito, estoque e liberação vêm do servidor no login.
- **Sincronização** em duas direções: envia pedidos, clientes e visitas pendentes e recebe catálogo, clientes, preços, condições de pagamento, títulos, histórico e agenda.
- **Clientes**: consulta, cadastro e edição. O CNPJ é consultado na ReceitaWS.
- **Produtos**: consulta com estoque, tabelas de preço e fatores de unidade.
- **Pedidos**: criação, edição e consulta. Inclui itens, descontos, preço mínimo/máximo, condição e forma de cobrança, parcelas e termo. O pedido pode ser impresso em cupom de 57 mm (celular) ou em folha A4 (desktop), com PDF gerado pelo jsPDF.
- **Títulos em aberto** por cliente. DANFE e boleto são baixados do servidor em PDF.
- **Histórico de vendas**, **agenda de visitas** (com localização por GPS) e **metas**.

**Módulo de OS** (ordens de serviço, só no celular)

- Visão geral, diário e despesas (ambos com foto pela câmera) e histórico.
- Quem entra com um usuário de OS só vê as telas de OS. O vendedor não vê essas telas.

## Tecnologias

### Interface

| Tecnologia | Uso |
|---|---|
| [Vue 3](https://vuejs.org) (`<script setup>`, Composition API) | Componentes e telas |
| [TypeScript 6](https://www.typescriptlang.org) (strict) + `vue-tsc` | Tipagem e checagem de tipos no build |
| [Vite 8](https://vite.dev) | Servidor de desenvolvimento e build |
| [Vue Router 4](https://router.vuejs.org) | Rotas com hash history e guarda por perfil (vendas × OS) |
| [Pinia 4](https://pinia.vuejs.org) | Estado: `auth`, `pedido`, `sync` |
| [Tailwind CSS 4](https://tailwindcss.com) (`@tailwindcss/vite`) | Estilos |
| Instrument Sans (`@fontsource-variable`) | Tipografia |
| [jsPDF](https://github.com/parallax/jsPDF) | PDF do pedido (cupom e A4) |

**Compatibilidade com WebViews antigos:** o Tailwind 4 gera CSS para o Chrome 111 ou mais novo. Em aparelhos com Android System WebView desatualizado, todo o CSS dentro de `@layer` seria ignorado. O plugin `build/cssCompat.ts` reescreve o CSS final para o Chrome 90 usando **lightningcss** (converte `oklch`/`lab` em `rgb`) e **@csstools/postcss-cascade-layers** (remove os `@layer`). Ele também cria alternativas para `dvh` e para as propriedades soltas `translate`, `scale` e `rotate`. Por isso o build gera um só arquivo de CSS (`cssCodeSplit: false`).

### Celular: Capacitor 8

| Plugin | Uso |
|---|---|
| `@capacitor-community/sqlite` | Banco local SQLite (`newfocus.db`) |
| `@capacitor/camera` | Fotos de despesas e do diário de OS |
| `@capacitor/geolocation` | Localização das visitas |
| `@capacitor/filesystem` + `@capacitor-community/file-opener` | Salvar e abrir PDFs |
| `@capacitor/app`, `status-bar`, `splash-screen` | Botão voltar, barra de status, splash |
| `CapacitorHttp` | Chamadas SOAP e ReceitaWS sem restrição de CORS |

O plugin nativo `BancoAntigo` (`MainActivity` no Android) importa o banco do app Cordova antigo quando o app novo é instalado por cima dele (veja `src/db/legacy.ts`).

### Desktop: Tauri 2 (Rust)

| Componente | Uso |
|---|---|
| `tauri` 2 + `tauri-plugin-log` | Janela nativa (WebView2 no Windows, WebKitGTK no Linux) |
| `rusqlite` (bundled) | Banco SQLite em Rust, exposto por comandos (`src-tauri/src/db.rs`) |
| `tauri-plugin-http` com `native-tls` | HTTP com o TLS do sistema: o IIS dos clientes só aceita TLS 1.2 com cifras CBC, que o rustls não suporta |
| `tauri-plugin-fs`, `tauri-plugin-opener` | Gravar PDFs e abri-los no navegador padrão |
| `tauri-plugin-single-instance` | Uma só instância aberta |

Instaladores: NSIS (`.exe`) no Windows; `.deb` e AppImage no Linux. Detalhes em [`docs/desktop.md`](docs/desktop.md).

### Testes e ferramentas

| Ferramenta | Uso |
|---|---|
| [Vitest 5](https://vitest.dev) + jsdom | Testes unitários e de componentes (`src/**/*.test.ts`) |
| `sql.js` | SQLite em memória nos testes |
| `jeep-sqlite` | SQLite no navegador durante o `npm run dev` |
| `cargo test` | Testes do banco em Rust |
| Docker + `cargo-xwin` | Build dos instaladores desktop em container (`scripts/build-desktop-docker.sh`) |
| GitHub Actions | Workflow **Desktop (Tauri)** (`.github/workflows/desktop.yml`) |

## Arquitetura

```
src/
├── main.ts, App.vue
├── router/        Rotas, guarda por perfil e restauração da rolagem
├── stores/        Pinia: auth (sessão/usuário), pedido (pedido em edição), sync (progresso)
├── views/         Uma tela por rota (Login, Home, Clientes, Produtos, Pedidos, Títulos, Agenda, Metas, OS…)
├── components/    AppShell, Sidebar, BottomNav, Sheet, campos de formulário, chips, toasts…
├── composables/   Botão voltar, overlays, teclado, tela larga, confirmações, filtros…
├── services/
│   ├── soap.ts        Envelope SOAP e chamada executarComando
│   ├── sync/          Um módulo por comando SOAP (catálogo, clientes, pedidos, títulos, fiscal…)
│   ├── pedido/        Regras do pedido: preço, desconto, cálculo, financeiro, impressão
│   └── receitaWs.ts, clientes.ts, produtos.ts, metas.ts, agenda.ts, os.ts…
├── db/
│   ├── schema.ts      CREATE TABLE das tabelas locais
│   ├── upgrade.ts     Acrescenta colunas que faltam comparando o banco com o schema
│   ├── connection.ts  Acesso ao banco: Capacitor SQLite, jeep-sqlite (web) ou Rust (Tauri)
│   └── legacy.ts      Importação do banco do app Cordova
├── platform/      Diferenças por plataforma (HTTP, arquivos, menu de contexto), atrás de ehDesktop()
└── lib/           Formatação, datas, períodos, versão do app
src-tauri/         Projeto Rust do desktop (comandos, banco, configuração do Tauri)
android/, ios/     Projetos nativos gerados pelo Capacitor
build/cssCompat.ts Plugin Vite de compatibilidade do CSS
resources/         Fontes do ícone e do splash (veja resources/README.md)
docs/              Documentação do desktop e especificações/planos de design
```

**Comunicação com o servidor:** todas as operações usam o método `executarComando` de `https://{servidor}/NewAgeWebServiceSetup/EASWebService.asmx`. O envelope SOAP é montado à mão e a resposta é lida com `DOMParser`. O app informa ao servidor a data da compilação (`AAAAMMDD`) como versão.

**Offline primeiro:** o app trabalha sobre o SQLite local. Pedidos, clientes e visitas novos ficam pendentes até a próxima sincronização. Sair da conta apaga o banco local.

## Desenvolvimento

### Pré-requisitos

- Node 22
- Android: Android Studio e JDK 21
- iOS: macOS com Xcode e CocoaPods
- Desktop: Rust stable e as dependências do sistema listadas em [`docs/desktop.md`](docs/desktop.md)

### Comandos

```bash
npm install

npm run dev            # Vite em http://localhost:5173 (banco no navegador via jeep-sqlite)
npm run type-check     # vue-tsc
npm test               # Vitest
npm run test:watch

npm run build          # checagem de tipos + build em dist/
npm run build:sync     # build + cap sync (copia dist/ para android/ e ios/)
npx cap open android   # abre no Android Studio
npx cap open ios       # abre no Xcode

npm run desktop:dev    # app desktop com recarga do Vite
npm run desktop:build      # .deb e .exe (Windows) via Docker, em dist-desktop/
npm run desktop:build:deb  # apenas .deb
npm run desktop:build:exe  # apenas .exe (Windows)
npm run desktop:build:local  # build nativo da máquina, em src-tauri/target/release/bundle/
```

### Versão

- `package.json` → `version`: versão do app (também usada pelo Tauri).
- A data da compilação é gravada no build (`__BUILD_DATE__`, `__BUILD_VERSION__`) e enviada ao servidor.

## Documentação adicional

- [`docs/desktop.md`](docs/desktop.md): app desktop (diferenças em relação ao celular, build, onde ficam os dados, migração do Electron).
- [`resources/README.md`](resources/README.md): geração de ícones e splash.
- [`docs/superpowers/specs/`](docs/superpowers/specs/) e [`docs/superpowers/plans/`](docs/superpowers/plans/): especificações e planos de design da reescrita.
