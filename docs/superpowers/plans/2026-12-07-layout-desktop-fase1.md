# Layout desktop, Fase 1 (base e Novo Pedido): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No app desktop (Tauri), o shell usa a largura da tela e o Novo Pedido ganha layout próprio (ações visíveis, grade de produtos com o pedido ao lado, etapas em duas colunas), sem nenhuma mudança no celular ou tablet.

**Architecture:** `main.ts` marca o `<html>` com a classe `desktop` quando `ehDesktop()`. A variante Tailwind `desk:` aplica estilos só sob essa classe. Estrutura nova só do desktop entra com `v-if="desktop"` (composable `useDesktop`) ou dentro de `DesktopGrupo`, um componente que no celular devolve só os filhos (sem elemento) e no desktop os envolve num `div`. Um teste de snapshot do DOM do celular, gravado antes de qualquer mudança, prova que o DOM do celular não muda.

**Tech Stack:** Vue 3.5, Tailwind 4 (`@custom-variant`, `@utility`), Vitest + jsdom, Tauri 2, emulador Android (adb).

**Spec:** `docs/superpowers/specs/2026-12-07-layout-desktop-design.md`

## Global Constraints

- O layout desktop vale só no app Tauri (`ehDesktop()`). Nunca por largura de tela.
- Celular e tablet (inclusive tablet deitado ≥ 1024 px) ficam idênticos: mesmo DOM (fora tokens `desk:`) e mesmas capturas de tela.
- Uma classe existente nunca é editada ou removida para servir o desktop: só se acrescentam tokens `desk:` ao lado.
- Componentes só do desktop ficam em `src/components/desktop/`.
- A janela do desktop vai até 480 × 600: tudo que é desktop funciona estreito; colunas e painel lateral só a partir de larguras mínimas.
- Sem bibliotecas novas. Sem mudar regra de negócio, SOAP, banco ou o fluxo das quatro etapas.
- Textos de interface em português, no tom dos existentes.
- Trabalhar no branch `layout-desktop` (criado a partir de `main`). Commit ao fim de cada task, com o rodapé de coautoria do ambiente.

## Review Focus

1. **Janela desktop estreita (480–1023 px):** o layout continua usável, sem colunas espremidas; abaixo de 1280 px a alternância Buscar / No pedido volta. Teste na Task 6.
2. **Pedido sem número (novo, ainda não gravado):** a barra de ações não aparece, como o "⋯" hoje. Teste na Task 5.
3. **Pedido fechado (status ≠ A):** ações desabilitadas mostram o motivo em `title`; o painel "No pedido" mostra itens bloqueados (sem editar/excluir ativos). Testes nas Tasks 5 e 6.
4. **Ação em andamento:** clicar numa ação da barra passa pelo mesmo `acao(fn)` (uma por vez, `executar('acao', …)`); clique repetido não dispara em dobro. Teste na Task 5.
5. **Pedido sem itens na etapa Produtos (desktop largo):** o painel mostra o estado vazio, não some. Teste na Task 6.

---

### Task 1: Snapshot do DOM do celular (antes de qualquer mudança)

Prova automática de que o celular não muda. Escrita e gravada **antes** de tocar em qualquer outro arquivo.

**Files:**
- Create: `src/test/semDesk.ts`
- Create: `src/views/NovoPedidoView.mobile.test.ts`
- Create: `src/components/AppShell.mobile.test.ts`
- Generated: `src/views/__snapshots__/NovoPedidoView.mobile.test.ts.snap`, `src/components/__snapshots__/AppShell.mobile.test.ts.snap`

**Interfaces:**
- Produces: `semDesk(html: string): string` em `src/test/semDesk.ts`: remove de cada atributo `class="…"` os tokens que começam com `desk:` e normaliza espaços sobrando no atributo (múltiplos → um, sem espaço nas pontas; `class=""` vira sem atributo). Usado pelas Tasks seguintes que tocarem telas.

- [ ] **Step 1: Teste de `semDesk`** (no mesmo arquivo de teste do AppShell, ou `src/test/semDesk.test.ts`):
  - `semDesk('<div class="a desk:grid b desk:lg:grid-cols-2">')` → `'<div class="a b">'`
  - `semDesk('<div class="desk:grid">')` → `'<div>'`
  - `semDesk('<p>desk:texto</p>')` → inalterado (só mexe em atributos class)
- [ ] **Step 2: Implementar `semDesk`** e rodar `npx vitest run src/test` → PASS.
- [ ] **Step 3: `NovoPedidoView.mobile.test.ts`**: monta o `NovoPedidoView` como o `NovoPedidoView.test.ts` já faz (mesmos mocks de `vue-router`, `Sidebar`, `db/connection`, `@capacitor/app`; `window.scrollTo` mockado). Mocka `../services/produtos` (`buscarProdutosPedido` → 2 produtos, um com `observacao`) e `../services/pedido/itens` (`listarItens` → 1 item), e o pedido com `numpedido: '0000000001'`, `status: 'A'`, `tabela: 1`. Um `it` por etapa (0 a 3, via `etapa` do pedido), mais um para a etapa Produtos depois de digitar no campo de busca e enviar (para renderizar os cartões) e um para a aba "No pedido". Cada um: `expect(semDesk(host.innerHTML)).toMatchSnapshot()`. O ambiente é celular: `ehDesktop()` falso (não mockar `@tauri-apps/api/core`, que no jsdom já dá falso).
- [ ] **Step 4: `AppShell.mobile.test.ts`**: monta o `AppShell` (padrão de `AppShell.test.ts`) com slots `actions`, padrão e `footer` preenchidos, em tela estreita e em tela larga (`matchMedia` stub `matches: true`, que simula o tablet deitado), com e sem `back`. Snapshot de `semDesk(host.innerHTML)`.
- [ ] **Step 5: Gravar os snapshots** — `npx vitest run src/views/NovoPedidoView.mobile.test.ts src/components/AppShell.mobile.test.ts` → PASS, arquivos `.snap` criados. Abrir o `.snap` do Novo Pedido e conferir que há cartões de produto com Adicionar, o item no pedido e as quatro etapas (senão os mocks não renderizaram o conteúdo; corrigir antes de seguir).
- [ ] **Step 6: Commit** — `test: snapshot do DOM do celular para o layout desktop`.

Regra para todas as tasks seguintes: estes snapshots **nunca** são regravados (`-u` proibido). Se quebrarem, a mudança alterou o celular e deve ser corrigida.

### Task 2: Capturas de referência no emulador (antes de qualquer mudança)

**Files:**
- Create: `scripts/capturas-mobile.sh`
- Output (não versionado): `capturas/antes/`, `capturas/depois/` (acrescentar `capturas/` ao `.gitignore`)

**Interfaces:**
- Produces: `scripts/capturas-mobile.sh <pasta>`: com um emulador ligado, liga o modo demo do Android (relógio 12:00, bateria cheia, sem notificações, via `adb shell settings put global sysui_demo_allowed 1` e `am broadcast -a com.android.systemui.demo …`), e para cada tela da lista abaixo pede ao operador para navegar até ela e apertar Enter, salvando `adb exec-out screencap -p > <pasta>/<nome>.png`. A comparação depois é `cmp` dos PNG; se algum diferir, abrir os dois e olhar.
- Telas (nomes de arquivo): `home`, `pedido-1-cliente`, `pedido-2-busca` (com resultado de busca), `pedido-2-no-pedido`, `pedido-3-pagamento`, `pedido-4-revisao`, `pedido-acoes` (folha de ações aberta), `clientes`.

- [ ] **Step 1:** Achar o AVD com o app: ligar cada um (`~/Android/Sdk/emulator/emulator -avd <nome>`) e `~/Android/Sdk/platform-tools/adb shell pm list packages | grep -i newfocus` (o bundle id está em `capacitor.config.ts`). O usuário confirmou que um deles já tem o app logado.
- [ ] **Step 2:** Criar um AVD de tablet (`avdmanager create avd -n Tablet_Teste -k "<system image já instalada>" -d pixel_tablet`), instalar o app e logar. **Se o login pedir credenciais, parar e pedir ao usuário para logar.**
- [ ] **Step 3:** Instalar o build atual (`main`, sem mudanças) nos dois AVDs: `npm run build:sync && (cd android && ./gradlew installDebug)`.
- [ ] **Step 4:** Rodar `scripts/capturas-mobile.sh capturas/antes/celular` (retrato) e repetir para `capturas/antes/celular-paisagem` e `capturas/antes/tablet` (paisagem). Não sincronizar o app entre estas capturas e as da Task 8 (os dados precisam ser os mesmos).
- [ ] **Step 5: Commit** — script e `.gitignore`: `chore: script de capturas do mobile para comparação`.

### Task 3: Mecanismo do modo desktop

**Files:**
- Modify: `src/platform/index.ts`, `src/platform/index.test.ts`
- Modify: `src/main.ts`
- Modify: `src/style.css`
- Create: `src/composables/useDesktop.ts`, `src/composables/useDesktop.test.ts`
- Create: `src/components/desktop/DesktopGrupo.vue`, `src/components/desktop/DesktopGrupo.test.ts`
- Modify: `src/composables/useTelaLarga.ts`, `src/composables/useTelaLarga.test.ts`

**Interfaces:**
- Produces:
  - `marcarDesktop(raiz: HTMLElement = document.documentElement): void` em `src/platform/index.ts`: adiciona a classe `desktop` em `raiz` se `ehDesktop()`. Chamada em `main.ts` antes de `app.mount`.
  - `useDesktop(): boolean` em `src/composables/useDesktop.ts`: devolve `ehDesktop()` (constante na execução; não precisa ser reativo).
  - `DesktopGrupo` (`src/components/desktop/DesktopGrupo.vue`): `inheritAttrs: false`; no celular renderiza `slots.default()` sem elemento (fragmento); no desktop renderiza `<div v-bind="$attrs">` com o slot. Componente com render function (`defineComponent` + `h`), sem template.
  - `useTelaLarga(minimo = LARGURA_LARGA)`: o parâmetro novo troca o 1024 da media query. Chamadas atuais não mudam.
  - CSS em `style.css`:
    - `@custom-variant desk (&:where(.desktop, .desktop *));`
    - `@utility grade-cartoes { … }`: `display:grid; grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr)); gap: .75rem; background: transparent; border: 0; border-radius: 0; overflow: visible;` e, para os filhos diretos `& > li`: fundo `--color-surface`, borda `1px solid` na cor de `.panel`, `border-radius: 1rem` (as mesmas de `.panel`). Usada como `desk:grade-cartoes` num `ul.list`; precisa vencer o `divide-y` (bordas de cima/baixo dos `li`).
    - `.desktop .page { padding-inline: 1.5rem }`.

- [ ] **Step 1: Testes que falham:**
  - `platform/index.test.ts`: `marcarDesktop(el)` com `isTauri` true → `el.classList.contains('desktop')`; com false → não contém.
  - `useDesktop.test.ts`: com `../platform` mockado (`ehDesktop` true/false), devolve o mesmo valor.
  - `DesktopGrupo.test.ts`: com `useDesktop`/plataforma falso, `<DesktopGrupo class="x"><p>a</p><p>b</p></DesktopGrupo>` dentro de um `<section>` → `section.innerHTML === '<p>a</p><p>b</p>'`; com verdadeiro → `'<div class="x"><p>a</p><p>b</p></div>'`.
  - `useTelaLarga.test.ts`: `useTelaLarga(1280)` chama `matchMedia('(min-width: 1280px)')`.
- [ ] **Step 2:** `npx vitest run src/platform src/composables src/components/desktop` → FAIL pelos motivos esperados.
- [ ] **Step 3:** Implementar o acima.
- [ ] **Step 4:** `npx vitest run` (tudo) → PASS, incluindo os snapshots da Task 1 sem regravar. `npm run type-check` → sem erros.
- [ ] **Step 5: Commit** — `feat(desktop): modo desktop com variante desk: e DesktopGrupo`.

### Task 4: Shell do desktop (largura e rodapé)

**Files:**
- Modify: `src/components/AppShell.vue`, `src/components/AppShell.test.ts`

**Interfaces:**
- Consumes: `useDesktop()`, `DesktopGrupo` (Task 3).
- Produces: com `useDesktop()` verdadeiro e `telaLarga`, `largura` passa a ser `max-w-[100rem]` (header, main e rodapé). Celular/tablet: `max-w-4xl` / `max-w-2xl` como hoje. O slot `footer` fica dentro de `<DesktopGrupo class="ml-auto max-w-xl">`: no desktop o conteúdo do rodapé ocupa no máximo 36 rem, alinhado à direita.

- [ ] **Step 1: Testes que falham** em `AppShell.test.ts` (mock de `../composables/useDesktop`):
  - desktop + tela larga → `main` tem a classe `max-w-[100rem]`;
  - não desktop + tela larga → `main` tem `max-w-4xl` (comportamento do tablet preservado);
  - desktop com slot `footer` → o conteúdo do rodapé está dentro de um `div.ml-auto.max-w-xl`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run` → PASS (snapshots da Task 1 intactos). `npm run type-check`.
- [ ] **Step 5:** `npm run build` e `grep -c 'where(.desktop' dist/assets/*.css` → ≥ 1 (a variante `desk:` foi gerada). Depois `npm run desktop:dev`, logar e olhar Início, Clientes e um pedido em janela maximizada e em 1366 px: conteúdo usa a largura, nada quebrou. (Listas ainda esticadas é esperado; ficam para a Fase 2.)
- [ ] **Step 6: Commit** — `feat(desktop): shell usa a largura da tela`.

### Task 5: Ações do pedido visíveis no desktop

**Files:**
- Create: `src/components/desktop/AcoesPedido.vue`, `src/components/desktop/AcoesPedido.test.ts`
- Modify: `src/views/NovoPedidoView.vue` (tipo da ação, `#actions` do AppShell ~1381-1386, botão "Mais ações" do rodapé da Revisão ~1917-1920, ponto de inserção antes do `<nav aria-label="Etapas do pedido">`)
- Modify: `src/views/NovoPedidoView.test.ts`

**Interfaces:**
- Produces:
  - `export interface AcaoPedido { label: string; icon: string; fn: () => unknown; motivo: string | null; danger?: boolean }` em `AcoesPedido.vue` (o `computed acoes` do Novo Pedido passa a ser tipado com ela).
  - `AcoesPedido`: props `{ acoes: AcaoPedido[]; ocupado: boolean }`, emit `executar(fn: () => unknown)`. Renderiza `<div role="toolbar" aria-label="Ações do pedido">` com um `btn btn-tonal btn-sm` (ícone + texto) por ação não-`danger`, em `flex flex-wrap gap-2`, e as `danger` num grupo `ml-auto`. Botão com `motivo` → `disabled` e `title=motivo`; com `ocupado` → todos `disabled`.
- No `NovoPedidoView`:
  - `const desktop = useDesktop()`.
  - Barra: `<AcoesPedido v-if="desktop && store.cabecalho.numpedido" :acoes="acoes" :ocupado="!!ocupado" class="px-4 pt-3 desk:px-6" @executar="acao" />`, logo antes do `<nav>` das etapas (não fica fixa; a faixa de etapas continua fixa como hoje).
  - O botão "⋯ Mais ações" do topo e o do rodapé da Revisão ganham `v-if="!desktop"` (no celular o `v-if` é verdadeiro e o DOM não muda). Imprimir e Finalizar do rodapé continuam.

- [ ] **Step 1: Testes que falham** em `AcoesPedido.test.ts`:
  - 3 ações (uma com `motivo: 'Pedido fechado'`, uma `danger`) → 3 botões; o com motivo está `disabled` e com `title="Pedido fechado"`; o `danger` está dentro do grupo `.ml-auto`.
  - clicar num botão habilitado emite `executar` com a `fn` daquela ação.
  - `ocupado: true` → todos `disabled`; clicar não emite.
- [ ] **Step 2:** Em `NovoPedidoView.test.ts`, com `useDesktop` mockado verdadeiro: pedido com número → existe `[role="toolbar"][aria-label="Ações do pedido"]` e não existe `button[aria-label="Mais ações"]`; pedido novo (sem `numpedido`) → não existe a toolbar. Com falso: existe "Mais ações" e não existe a toolbar.
- [ ] **Step 3:** Rodar → FAIL.
- [ ] **Step 4:** Implementar.
- [ ] **Step 5:** `npx vitest run` → PASS (snapshots da Task 1 intactos). `npm run type-check`.
- [ ] **Step 6: Commit** — `feat(desktop): ações do pedido visíveis em barra`.

### Task 6: Etapa Produtos em grade, com o pedido ao lado

**Files:**
- Create: `src/components/desktop/PainelPedido.vue`, `src/components/desktop/PainelPedido.test.ts`
- Modify: `src/views/NovoPedidoView.vue` (etapa 2, ~1550-1672)
- Modify: `src/views/NovoPedidoView.test.ts`

**Interfaces:**
- Consumes: `useDesktop`, `useTelaLarga(1280)`, `DesktopGrupo`, utilitário `grade-cartoes` (Task 3); `ItemPedido` e `LegendaDestaque` existentes.
- Produces:
  - `PainelPedido`: props `{ itens: any[]; detalhes: (item: any) => DetalheItem[]; aberto: boolean; divergentes: boolean }`, emits `editar(item)`, `excluir(item)`. `<aside aria-label="Itens do pedido">` com título "No pedido (N)", `LegendaDestaque` se `divergentes`, a lista de `ItemPedido` (`editavel`, `:bloqueado="!aberto"`) e, sem itens, `EmptyState` com `icon="cart"` e `label="Nenhum item no pedido"`. Fixo na rolagem (`sticky`, abaixo da barra e da faixa de etapas) com rolagem própria (`max-h` até o rodapé, `overflow-y-auto`).
- No `NovoPedidoView`, etapa 2:
  - `const { telaLarga: painelLateral } = useTelaLarga(1280)` e `const comPainel = computed(() => desktop && painelLateral.value)`.
  - `Segmented` Buscar/No pedido: `v-if="aberto && !comPainel"`. Com `comPainel`, a área de busca aparece sempre (`aberto`) e a lista "No pedido" sai da coluna principal.
  - Estrutura: o conteúdo da etapa fica em `<DesktopGrupo class="min-[1280px]:grid min-[1280px]:grid-cols-[minmax(0,1fr)_22rem] gap-4 items-start">`, com a coluna principal em `<DesktopGrupo class="space-y-4 min-w-0">` e `<PainelPedido v-if="comPainel" …>` como segunda coluna.
  - Busca: o bloco `div.space-y-3` com SearchField, Segmented de campo e grupo ganha `desk:lg:flex desk:lg:items-center desk:lg:gap-3 desk:lg:space-y-0`; o SearchField `desk:lg:flex-1`.
  - Lista de produtos: o `ul.list` ganha `desk:grade-cartoes`. Os cartões mantêm o mesmo conteúdo.
  - `prodView` ao entrar em `comPainel` passa a `'buscar'` (o painel mostra o pedido).

- [ ] **Step 1: Testes que falham** em `PainelPedido.test.ts`:
  - 2 itens → 2 `ItemPedido` e título "No pedido (2)"; clicar em Editar do primeiro emite `editar` com ele.
  - 0 itens → texto "Nenhum item no pedido".
  - `aberto: false` → botões Editar/Excluir `disabled`.
- [ ] **Step 2:** Em `NovoPedidoView.test.ts`, desktop verdadeiro e `matchMedia` com `matches: true` (≥ 1280): na etapa Produtos não há o `Segmented` "Buscar produtos / No pedido" e há `aside[aria-label="Itens do pedido"]`; com `matches: false` (janela estreita): há o `Segmented` e não há o `aside`.
- [ ] **Step 3:** Rodar → FAIL.
- [ ] **Step 4:** Implementar.
- [ ] **Step 5:** `npx vitest run` → PASS (snapshots da Task 1 intactos). `npm run type-check`.
- [ ] **Step 6:** `npm run desktop:dev`: buscar produtos em 1920 px (vários cartões por linha + painel), 1366 px (painel visível) e 1100 px (sem painel, alternância de volta), e na janela mínima de 480 px (um cartão por linha). Adicionar, atualizar e excluir um item pelo cartão e pelo painel.
- [ ] **Step 7: Commit** — `feat(desktop): produtos do pedido em grade com o pedido ao lado`.

### Task 7: Etapas Cliente, Pagamento e Revisão em duas colunas

**Files:**
- Modify: `src/views/NovoPedidoView.vue` (etapa 1 ~1429-1547, etapa 3 ~1674-1800, etapa 4 ~1800-1903)
- Modify: `src/views/NovoPedidoView.test.ts`

**Interfaces:**
- Consumes: `DesktopGrupo` (Task 3).
- Mudanças (colunas só a partir de `lg`, 1024 px):
  - Etapa 1: a `section` do cliente e o `fieldset` das condições ficam em `<DesktopGrupo class="lg:grid lg:grid-cols-2 gap-4 items-start space-y-4 lg:space-y-0">`. O título "Para quem é o pedido?" continua acima, fora do grupo.
  - Etapa 3: o `fieldset` das seções de pagamento ganha `desk:lg:grid desk:lg:grid-cols-2 desk:lg:gap-4 desk:lg:items-start desk:lg:space-y-0` (só classes, sem elemento novo).
  - Etapa 4: o bloco do total continua no topo. As seções ficam em `<DesktopGrupo class="lg:grid lg:grid-cols-2 gap-4 items-start space-y-4 lg:space-y-0">` com duas colunas `<DesktopGrupo class="space-y-4 min-w-0">`: esquerda Cliente e Produtos; direita Pagamento e Observações.

- [ ] **Step 1: Teste que falha** em `NovoPedidoView.test.ts`, desktop verdadeiro: na Revisão, as seções Cliente e Produtos têm o mesmo `parentElement`, diferente do pai de Pagamento e Observações, e os dois pais têm o mesmo avô com a classe `lg:grid-cols-2`. Na etapa 1, a `section` do cliente e o `fieldset` têm um pai com `lg:grid-cols-2`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run` → PASS (snapshots da Task 1 intactos). `npm run type-check`.
- [ ] **Step 5:** `npm run desktop:dev`: as três etapas em 1920 px, 1366 px e 800 px (uma coluna).
- [ ] **Step 6: Commit** — `feat(desktop): etapas do pedido em duas colunas`.

### Task 8: Verificação final da fase e documentação

**Files:**
- Modify: `docs/desktop.md`

- [ ] **Step 1:** `npm run type-check && npm test` → tudo verde, com os snapshots da Task 1 **sem** regravar (`git diff main -- '*.snap'` vazio).
- [ ] **Step 2:** Revisão do diff: `git diff main -- src` e, para cada linha de template ou CSS fora de `desk:`, `v-if="desktop"`/`comPainel`, `DesktopGrupo` e `components/desktop/`, ter uma justificativa (ex.: tipo `AcaoPedido`). Nenhuma classe antiga alterada.
- [ ] **Step 3:** Capturas depois: instalar o branch nos mesmos AVDs (`npm run build:sync && (cd android && ./gradlew installDebug)`), rodar `scripts/capturas-mobile.sh capturas/depois/<celular|celular-paisagem|tablet>` e comparar cada PNG com `cmp capturas/antes/X capturas/depois/X`. Esperado: idênticos. Se algum diferir, abrir os dois e explicar; diferença real no layout bloqueia a fase.
- [ ] **Step 4:** `npm run desktop:build` e instalar o `.deb` gerado: conferir o pedido completo (criar, adicionar itens pela grade, pagamento, revisão, finalizar e uma ação da barra) em tela cheia.
- [ ] **Step 5:** `docs/desktop.md`: nova seção "Layout do desktop" explicando a classe `desktop` no `<html>`, a variante `desk:`, `useDesktop`, `DesktopGrupo`, `grade-cartoes`, a pasta `components/desktop/`, a regra "nunca mudar classe existente, só acrescentar `desk:`" e os snapshots/capturas que protegem o celular.
- [ ] **Step 6: Commit** — `docs: layout do desktop`.
