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

## Layout do desktop

No desktop as telas aproveitam a largura da janela, e o celular e o tablet continuam exatamente como antes. O layout próprio vale só no app Tauri, nunca pela largura da tela: um tablet deitado tem a mesma largura de um notebook e segue com o layout do celular.

- **Classe `desktop` no `<html>`:** `marcarDesktop()` (`src/platform/index.ts`) a coloca na abertura do app, só no Tauri.
- **Variante `desk:`** (`src/style.css`): `desk:lg:grid`, `desk:grade-cartoes` etc. valem só com a classe `desktop`. No celular a classe fica no elemento sem efeito.
- **`useDesktop()`** (`src/composables/useDesktop.ts`): para o que muda de estrutura, como `v-if="desktop"`.
- **`DesktopGrupo`** (`src/components/desktop/`): no desktop vira um `<div>` com as classes recebidas; no celular renderiza só os filhos, sem elemento a mais. Serve para agrupar seções em colunas sem mexer no DOM do celular.
- **`grade-cartoes`:** utilitário que transforma uma `ul.list` em grade de cartões lado a lado (`desk:grade-cartoes`).
- **`src/components/desktop/`:** componentes que só o desktop usa (barra de ações do pedido com o menu Mais ações, painel de itens, `DesktopGrupo`).
- **`PainelFiltros`** (`src/components/desktop/`) **e `useFilters`:** no desktop os filtros das listas ficam numa barra sempre visível acima da lista e valem na hora, sem botão Aplicar; no celular continuam na folha "Filtros", como antes.
- **`.tabela`** (`src/style.css`): estilo das tabelas de Pedidos, Títulos e Histórico.
- **`leitura`** (`src/style.css`): largura de leitura (até 960 px, centralizada) para as telas de detalhe e de formulário, como `desk:leitura` no `.page`.

O que já mudou (fase 1): o shell usa a largura da janela, as ações do rodapé ficam à direita, o pedido mostra as ações numa barra em vez de "Mais ações", os produtos aparecem em grade com os itens do pedido num painel ao lado (janela a partir de 1280 px) e as etapas Cliente, Pagamento e Revisão ficam em duas colunas (a partir de 1024 px).

Fase 2 (listas): Clientes, Produtos, Pedidos, Histórico, Agenda e Objetivos têm a barra de filtros fixa; Clientes, Produtos e a Agenda aparecem em grade de cartões; Pedidos, Títulos e Histórico viram tabelas com a janela a partir de 900 px (abaixo disso, a lista de cartões), e em Pedidos as ações NF-e, Boleto e Reenviar ficam na própria linha.

Fase 3 (demais telas): o Cadastro de cliente fica em duas colunas (até ~1100 px); Produto, Visão geral da OS, Lançar despesa, Título, Venda e Diário usam a largura de leitura, e as três primeiras dividem as seções em duas colunas; os Objetivos aparecem em grade de cartões. O Login não muda.

Início, Sincronizar e Configuração usam a mesma largura de Pedidos (a do shell, sem limite próprio):

- **Início:** com o menu fixo (janela a partir de 1024 px), conta e sincronização ficam numa faixa só, com a sincronização à direita; e os últimos pedidos viram tabela, como em Pedidos. A partir de 768 px, os indicadores do mês ficam com os atalhos (Novo pedido, Novo cliente, Agenda) empilhados à direita. Os últimos pedidos ficam embaixo, na largura toda. No desktop a faixa diz "Clique para sincronizar" em vez de "Toque".
- **Sincronizar:** o botão fica na linha do estado e as opções viram blocos lado a lado (dois por linha; três a partir de 1280 px), com o marcado em destaque. A partir de 1024 px, as pendências ficam em três colunas. O Restaurar é uma linha, com o botão à direita.
- **Configuração:** segue a largura do conteúdo (container query, sem o menu lateral), não a da janela. Com o conteúdo a partir de 576 px, o servidor tem o título em cima e o campo ao lado do botão; a partir de 896 px (janela de ~1280 px com o menu fixo) fica tudo numa linha, com o título de no mínimo 14rem. As informações viram células lado a lado: três e duas e, a partir de 1024 px de conteúdo, as cinco numa linha.

Fase 4 (pedido): a barra de ações do pedido fica sempre numa linha. Nela aparecem as ações que se aplicam agora, quantas couberem na largura. As que não cabem, as que não se aplicam (com o motivo) e o Cancelar ficam no menu **Mais ações**. Na etapa Cliente, o cliente vira uma faixa na largura toda, com os dados numa linha, e os dados do pedido e as condições comerciais ficam lado a lado, com as condições em pares quando o painel tem largura (container query `@lg:`). Na Revisão, a coluna de Cliente e Produtos é a mais larga. O rodapé do pedido é uma linha à direita, com o total junto dos botões. Em todas as telas, os botões do rodapé têm a largura do texto (mínimo de 18rem) em vez de 576 px.

**Regra:** nunca alterar uma classe existente por causa do desktop. Acrescente `desk:...`, use `DesktopGrupo` ou um `v-if` com `useDesktop()`.

O celular fica protegido por duas verificações:

- **Snapshots do DOM** (`*.mobile.test.ts`, com `semDesk` de `src/test/`): comparam o HTML do celular sem os tokens `desk:` e sem comentários. Se um snapshot falhar, o celular mudou: corrija o código, não regrave o snapshot com `-u`.
- **Capturas do emulador** (`scripts/capturas-mobile.sh`): `capturar` grava as telas em `capturas/<pasta>` (com a barra de status fixa no modo demo do Android), e `comparar` confere os pixels de duas pastas, ignorando a barra de status. Grave antes e depois da mudança, no celular e no tablet, em retrato e paisagem.

## Pré-requisitos

- Node 22 e Rust stable (`rustup`).
- Linux: `sudo apt install libwebkit2gtk-4.1-dev librsvg2-dev patchelf build-essential libssl-dev libxdo-dev`.
- Windows: Visual Studio Build Tools (C++) e WebView2. O WebView2 já vem no Windows 10/11 atualizado; o instalador baixa se faltar.

## Comandos

```bash
npm run desktop:dev     # app em desenvolvimento, com recarga do Vite (porta 5173)
npm run desktop:build         # .deb e .exe (Windows) via Docker, em dist-desktop/
npm run desktop:build:deb     # apenas .deb
npm run desktop:build:exe     # apenas .exe (Windows)
npm run desktop:build:local   # build nativo da máquina, em src-tauri/target/release/bundle/
cargo test --manifest-path src-tauri/Cargo.toml   # testes do banco em Rust
```

O `desktop:dev` precisa da porta 5173 livre: feche outro `npm run dev` antes.

### Instaladores pelo Docker (.deb e .exe)

```bash
npm run desktop:build   # roda scripts/build-desktop-docker.sh: gera dist-desktop/NewFocus_<versão>_amd64.deb e NewFocus_<versão>_x64-setup.exe
```

Para gerar somente um instalador, use `npm run desktop:build:deb` ou
`npm run desktop:build:exe`.

- O `.deb` é compilado no Ubuntu 22.04 e roda no 22.04 ou mais novo (e no Debian 12).
- O `.exe` sai por compilação cruzada (`cargo-xwin` + NSIS) no Ubuntu 24.04, porque o instalador do Tauri exige o NSIS 3.09 ou mais novo.
- Na primeira vez, o `cargo-xwin` baixa o CRT e o SDK do Windows da Microsoft. O download fica no volume `newfocus-xwin`, e as dependências do Rust e do npm também ficam em volumes, então os builds seguintes são rápidos.

Outras opções: o instalador do Windows também pode ser gerado no próprio Windows ou pelo GitHub Actions (workflow **Desktop (Tauri)**, por execução manual ou por tag `desktop-v*`). O `npm run desktop:build:local` gera os instaladores da própria máquina (no Linux, `.deb` e AppImage; no Windows, `.exe`), sem Docker.

## Atualização automática

O app desktop verifica ao abrir se há versão nova no servidor de atualizações (API do pix-receiver, **Aplicações externas**). Se houver, mostra no canto da tela "Versão X disponível", com **Depois** e **Instalar e reiniciar**. Na Configuração, junto da versão do app, **Verificar atualizações** repete a verificação e diz se está em dia ou por que falhou. Antes de instalar, se houver clientes, pedidos ou visitas não sincronizados, o app avisa: eles ficam no banco e são enviados na próxima sincronização. O updater confere a assinatura do pacote antes de instalar. No Linux, o `.deb` pede a senha de administrador. No Windows, o instalador roda sem perguntas e o app reinicia.

Só os builds do `npm run desktop:release` têm updater. Ele vem na configuração `src-tauri/release.conf.json`, gerada pelo release e fora do git. O `npm run desktop:build` gera pacotes sem updater: nada aparece, e **Verificar atualizações** responde "em dia". Quem instalou um build sem updater precisa instalar à mão, uma vez, o primeiro pacote gerado pelo release.

### Uma vez: chaves e tokens

1. Par de chaves de assinatura das atualizações (a senha é pedida na geração):

   ```bash
   npx tauri signer generate -w ~/.tauri/newfocus.key
   ```

   Guarde a chave privada **e** a senha num cofre de senhas e numa cópia offline, nunca no repositório. Sem elas, os apps instalados não aceitam mais nenhuma atualização, e só reinstalando à mão.
2. No servidor, em **Aplicações externas**, crie a aplicação e dois tokens: um de **atualização** e um de **publicação**.
3. Na raiz do projeto, crie `.env.release.local` (ignorado pelo git):

   ```bash
   NEWFOCUS_UPDATER_TOKEN=...      # token de atualização: vai embutido no app
   NEWFOCUS_PUBLISH_TOKEN=...      # token de publicação: nunca sai desta máquina
   UPDATER_BASE_URL=https://pix.voltplus.com.br/api/apps/<slug>   # padrão: .../apps/newfocus
   # UPDATER_KEY_FILE=~/.tauri/newfocus.key                       # padrão
   # TAURI_SIGNING_PRIVATE_KEY_PASSWORD=...                       # se faltar, é perguntada
   ```

### A cada versão

```bash
npm run desktop:release -- "Notas opcionais"
```

Usa a versão do `package.json`. Para publicar outra, aumente antes o `version` (o Tauri lê de lá) e faça o commit. Na ordem, o comando:

1. Confere os tokens e a chave, e testa a senha.
2. Pergunta ao servidor se a versão já foi publicada. Se já foi, para antes de compilar.
3. Gera o `release.conf.json` e compila no Docker o `.deb` e o `.exe` com as assinaturas (`.sig`), em `dist-desktop/`.
4. Envia tudo ao servidor.

**Os apps instalados recebem a versão assim que o envio termina.** O comando não muda a versão nem faz commit. Se o envio falhar, confira a versão no servidor. Se ela não estiver lá, rode de novo ou envie pela tela os arquivos de `dist-desktop/`. Os testes do envio rodam com `npm run test:release`.

O token de atualização vai embutido no app. Se ele for revogado, os apps que o têm param de receber atualizações. Para trocar sem perder ninguém, publique uma versão com o token novo, acompanhe as instalações e só então revogue o antigo. O token de publicação sozinho não instala nada, porque o app recusa pacote sem a assinatura da chave privada. Mesmo assim, revogue-o se vazar.

### Dados enviados pelo app

Nos builds com token, ao abrir e depois do login, o app envia em segundo plano (5 s de limite, falhas ignoradas) o identificador da instalação, a versão, o sistema, o nome da máquina e o usuário. O identificador é um UUID guardado em `installation-id`, na pasta de configuração do app. O servidor acrescenta o IP. Senhas e dados de pedidos não são enviados.

## Onde ficam os dados

| | Linux | Windows |
|---|---|---|
| Banco (`newfocus.db`) | `~/.local/share/br.com.newfocus.desktop/` | `%LOCALAPPDATA%\br.com.newfocus.desktop\` |
| PDFs gerados | `~/.cache/br.com.newfocus.desktop/pdf/` | `%LOCALAPPDATA%\br.com.newfocus.desktop\pdf\` |

Sair da conta apaga o banco e os PDFs.

## Troca do app Electron pelo novo

Os dados do app Electron **não são importados**. Antes de instalar o novo app, o vendedor precisa **sincronizar todos os pedidos no app antigo**. No app novo, ele faz login e uma sincronização completa.

## Observações

- **TLS:** o webservice SOAP dos clientes (IIS) só aceita TLS 1.2 com cifras CBC. Por isso o plugin HTTP (e o updater, que compartilha o mesmo `reqwest`) usa `native-tls` (OpenSSL compilado junto no Linux, SChannel no Windows) em vez do rustls padrão. Veja `src-tauri/Cargo.toml`.
- **Instalador sem assinatura:** sem certificado de assinatura de código, o Windows SmartScreen avisa na primeira execução ("Mais informações" → "Executar assim mesmo").
- **Instância única:** abrir o app de novo traz a janela existente para frente.
