# Layout desktop, fase 2 (listas): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No app desktop, as listas aproveitam a largura: filtros numa barra sempre visível, Clientes/Produtos/Agenda em grade de cartões, Pedidos/Títulos/Histórico em tabela com as ações na linha. O celular e o tablet não mudam.

**Architecture:** Mesmo mecanismo da fase 1 (`desk:`, `useDesktop()`, `DesktopGrupo`, `components/desktop/`). Os filtros ganham um modo desktop no `useFilters` (o rascunho é o próprio filtro e cada mudança aplica) e um invólucro `PainelFiltros` que no celular é a mesma `Sheet` e no desktop vira uma barra na página. As tabelas são blocos `v-else-if` só do desktop, antes da lista atual.

**Tech Stack:** Vue 3.5, Tailwind 4, Vitest + jsdom (banco sql.js de `src/test/sqlite`), adb/emulador para as capturas.

**Spec:** `docs/superpowers/specs/2026-12-07-layout-desktop-design.md` (seções "Base", "Fase 2: listas" e "Verificação").

## Global Constraints

- O layout desktop vale só no app Tauri (`ehDesktop()`), nunca por largura de tela.
- Classe existente nunca é editada ou removida para servir o desktop: só se acrescenta `desk:`, `v-if`/`v-else-if` com `desktop`, `DesktopGrupo` ou componente em `src/components/desktop/`.
- Janela mínima do Tauri 480 × 600: grades com `auto-fill`; tabelas só a partir de 900 px de janela, abaixo disso volta a lista de cartões.
- Filtros no desktop: os mesmos filtros e funções (`useFilters`), aplicados assim que mudam, sem o botão "Aplicar filtros" e sem o botão Filtros.
- Em Pedidos, a linha leva NF-e/DANFE, Boleto, Reenviar e a caixa Marcar, com as mesmas condições de hoje (`motivoNfe`, `motivoBoleto`, status `V`); clicar na linha abre o pedido. Sem ordenação.
- Rolagem progressiva (`useListaProgressiva`), "Carregar mais" e paginação continuam como estão.
- Snapshots `*.mobile.test.ts` nunca são regravados com `-u` depois de criados.
- Tailwind 4 e Vue 3, sem bibliotecas novas.

## Review Focus

1. **Filtro removido pelo chip / Limpar no desktop:** a lista refaz a busca uma vez só, com os valores padrão (sem busca dupla). Teste na Task 2.
2. **Destaque de cliente com título em aberto na grade:** o fundo amarelo e a borda esquerda continuam visíveis no cartão (a grade não pode cobrir as classes do item). Teste na Task 4.
3. **Clique numa ação da linha da tabela de Pedidos:** executa só a ação, sem abrir o pedido. Teste na Task 5.
4. **Janela do desktop estreita (< 900 px):** a tabela some e volta a lista de cartões com as mesmas ações. Teste na Task 5.
5. **Folha de outro uso aberta a partir da barra de filtros (Agenda: escolher cliente):** a escolha aplica o filtro no desktop. Teste na Task 3.

---

### Task 1: Proteções do celular para as listas

**Files:**
- Create: `src/views/ListasMobile.mobile.test.ts`, `.superpowers/sdd/2026-12-07-layout-desktop-fase2/sequencia.sh` (git-ignored)
- Snapshot: `src/views/__snapshots__/ListasMobile.mobile.test.ts.snap`

**Interfaces:**
- Consumes: `semDesk` (`src/test/semDesk.ts`), banco de teste `src/test/sqlite` (`abrirBanco`, `inserir`).

- [ ] **Step 1:** Teste com data fixa (`vi.useFakeTimers({ toFake: ['Date'] })`, `vi.setSystemTime(new Date('2026-12-07T10:00:00'))`), fora do desktop, que monta cada tela com dados inseridos e grava `semDesk(host.innerHTML)` em snapshot: Clientes (um cliente com título, um sem), Produtos, Pedidos (um pedido status `A`, um `V` com NF-e permitida), Títulos do cliente, Histórico de vendas, Agenda, Metas (serviço do servidor mockado). Para Clientes, Pedidos e Agenda, também o HTML de `document.body` com a folha de filtros aberta (clique no botão Filtros).
- [ ] **Step 2:** `npx vitest run src/views/ListasMobile.mobile.test.ts` duas vezes; a segunda passa sem `-u` (estável).
- [ ] **Step 3:** Capturas "antes" no emulador (mesmo código do celular de hoje): `sequencia.sh` da fase 2 navega Clientes, Clientes com filtros abertos, Produtos, Pedidos, Pedidos com filtros abertos, Histórico, Agenda, Objetivos e Títulos de um cliente; rodar nas 4 configurações (celular, celular-paisagem, tablet, tablet-retrato) em `capturas/antes-f2/<config>`, duas vezes cada, conferindo estabilidade com `scripts/capturas-mobile.sh comparar`.
- [ ] **Step 4: Commit** — `test: snapshots do celular das listas`.

### Task 2: Filtros no modo desktop

**Files:**
- Modify: `src/composables/useFilters.ts`
- Create: `src/composables/useFilters.test.ts`, `src/components/desktop/PainelFiltros.vue`, `src/components/desktop/PainelFiltros.test.ts`

**Interfaces:**
- Produces: `useFilters(defaults, onApply)` com a mesma assinatura e retorno. No desktop: `draft === filtros`; mudança em `filtros` chama `onApply` uma vez por tique (watch profundo); `abrir()` não faz nada; `aplicar()` chama `onApply`; `limpar()` e `remover(key)` voltam ao padrão e aplicam pelo watch (uma busca só). Fora do desktop, comportamento idêntico ao atual.
- Produces: `PainelFiltros` com props `{ open: boolean; title: string }`, emits `close`, `limpar`, slots `default` e `footer`. Fora do desktop renderiza `<Sheet :open :title @close>` com os mesmos slots. No desktop renderiza `<section aria-label="Filtros" class="panel p-4">` com o slot default e um botão "Limpar filtros" (`btn btn-ghost btn-sm`) que emite `limpar`; ignora `footer` e `open`.

- [ ] **Step 1: Testes que falham** em `useFilters.test.ts` (desktop mockado em `../composables/useDesktop`): fora do desktop, `draft` é cópia e só `aplicar()` chama `onApply`; no desktop, `draft` é `filtros`, mudar um campo chama `onApply` 1 vez após `nextTick`, `remover('x')` chama 1 vez e volta ao padrão, `limpar()` chama 1 vez. Em `PainelFiltros.test.ts`: fora do desktop há `[role="dialog"]` no `body` com o título e o rodapé; no desktop há `section[aria-label="Filtros"]` no próprio host, sem dialog, e "Limpar filtros" emite `limpar`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run src/composables src/components` → PASS.
- [ ] **Step 5: Commit** — `feat(desktop): filtros aplicados na hora, em barra na página`.

### Task 3: Barra de filtros nas seis telas

**Files:**
- Modify: `src/views/ConsultaClientesView.vue`, `ConsultaProdutosView.vue`, `ConsultaPedidosView.vue`, `HistoricoVendasView.vue`, `AgendaView.vue`, `MetasView.vue`
- Test: `src/views/ListasDesktop.test.ts`

**Interfaces:**
- Consumes: `PainelFiltros`, `useFilters` (Task 2), `useDesktop`.
- Em cada tela: a `<Sheet :open="showFiltros" …>` dos filtros vira `<PainelFiltros :open="showFiltros" … @limpar="limparFiltros">` e passa para dentro de `.page`, logo depois da busca (no celular continua indo para o `body` pelo Teleport da Sheet: o lugar no template só move marcadores de comentário). `FilterButton` e `FilterChips` ganham `v-if="!desktop"`. O `div.space-y-5` do formulário ganha `desk:flex desk:flex-wrap desk:items-end desk:gap-4 desk:space-y-0`, e cada campo um `desk:` de largura (ex.: `desk:w-56`; período e segmentados com largura natural).

- [ ] **Step 1: Testes que falham** em `ListasDesktop.test.ts` (desktop mockado verdadeiro): em Pedidos, `section[aria-label="Filtros"]` está na página, não há botão "Filtros" nem dialog; marcar a situação "Enviados" refaz a busca (a lista mostra só o pedido `V`). Em Agenda, escolher um cliente na folha "Selecionar cliente" aplica o filtro (Review Focus 5).
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar nas seis telas.
- [ ] **Step 4:** `npx vitest run` → PASS, com `ListasMobile.mobile.test.ts` intacto.
- [ ] **Step 5:** Visual no harness de preview em 1920, 1366 e 480 px: Clientes, Pedidos, Histórico, Agenda, Objetivos.
- [ ] **Step 6: Commit** — `feat(desktop): barra de filtros nas listas`.

### Task 4: Clientes, Produtos e Agenda em grade de cartões

**Files:**
- Modify: `src/style.css` (`grade-cartoes`), `src/views/ConsultaClientesView.vue`, `ConsultaProdutosView.vue`, `AgendaView.vue`
- Test: `src/views/ListasDesktop.test.ts`

**Interfaces:**
- `grade-cartoes`: a regra dos itens passa a `:where(& > li)` (especificidade zero), para as classes do próprio item (destaque de títulos) prevalecerem.
- Clientes, Produtos e cada grupo da Agenda: `ul.list` ganha `desk:grade-cartoes`. Agenda: "Incluir visita" ganha `desk:w-auto`.

- [ ] **Step 1: Teste que falha**: no desktop, a `ul` de Clientes tem `desk:grade-cartoes` e o cartão com título mantém `bg-sun-100/70`; e um teste de CSS que confere no CSS gerado (`vite build`, ou leitura do `style.css`) que a regra de itens da grade está em `:where(` (Review Focus 2).
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run` → PASS. Preview em 1920/1366/480: o cartão destacado mostra fundo e borda amarelos.
- [ ] **Step 5: Commit** — `feat(desktop): clientes, produtos e agenda em grade`.

### Task 5: Pedidos em tabela

**Files:**
- Modify: `src/style.css` (classe `.tabela` em `@layer components`), `src/views/ConsultaPedidosView.vue`
- Test: `src/views/ListasDesktop.test.ts`

**Interfaces:**
- `.tabela`: tabela com aparência de `panel` (fundo, borda, cantos), `th` em `meta` com fundo `cream`, células `px-4 py-3`, linhas divididas, `tabular-nums` onde há números, linha com `hover:bg-ink-50`.
- `const { telaLarga: janelaTabela } = useTelaLarga(900)`, `const tabela = computed(() => desktop && janelaTabela.value)`.
- Antes de `<ul v-else class="list">`: `<table v-else-if="tabela" class="tabela">` com colunas Nº, Data, Cliente, Itens, Total, Situação (`StatusChip`), Ações. A linha tem `@click="abrirPedido(p)"` e `cursor-pointer`; o Nº é um `<button>` (teclado) com `aria-label="Abrir pedido N"`; a célula de ações tem `@click.stop` e os mesmos botões e caixa Marcar da lista, com as mesmas condições.

- [ ] **Step 1: Testes que falham**: desktop e janela ≥ 900 → há `table` com uma linha por pedido e os botões da linha; clicar em "Boleto"/"Marcar" não chama `router.push`; clicar na célula do cliente chama. Janela < 900 → sem `table`, com a `ul.list` (Review Focus 3 e 4).
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run` → PASS. Preview em 1920/1366/800.
- [ ] **Step 5: Commit** — `feat(desktop): pedidos em tabela com as ações na linha`.

### Task 6: Títulos do cliente e Histórico de vendas em tabela

**Files:**
- Modify: `src/views/ConsultaTitulosView.vue`, `src/views/HistoricoVendasView.vue`
- Test: `src/views/ListasDesktop.test.ts`

**Interfaces:**
- Consumes: `.tabela`, `useTelaLarga(900)` (Task 5).
- Títulos: colunas Nº, Cobrança, Empresa, Vencimento (vencido em `text-danger-700`), Valor; o Nº é `RouterLink` para o título; a linha inteira abre o título.
- Histórico: colunas Nº, Data, Cliente, Itens, Total; a linha abre a venda (`abrirVenda`), Nº é `<button>`.

- [ ] **Step 1: Testes que falham**: desktop largo → `table` nas duas telas com as colunas acima; janela estreita → lista.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npx vitest run` → PASS. Preview.
- [ ] **Step 5: Commit** — `feat(desktop): títulos e histórico em tabela`.

### Task 7: Verificação da fase 2 e documentação

**Files:**
- Modify: `docs/desktop.md`

- [ ] **Step 1:** `npm run type-check && npm test` → verde; `git diff <commit da Task 1> -- '*.snap'` vazio.
- [ ] **Step 2:** Revisão do diff de `src` desde o início da fase: cada linha fora de `desk:`, `desktop`/`tabela`, `PainelFiltros`, `components/desktop/` tem justificativa.
- [ ] **Step 3:** Instalar o branch no emulador e rodar a sequência da fase 2 nas 4 configurações em `capturas/depois-f2/<config>`; comparar com `capturas/antes-f2`. Esperado: tudo igual.
- [ ] **Step 4:** `npm run desktop:build` → `.deb` e `.exe`.
- [ ] **Step 5:** `docs/desktop.md`: atualizar "Layout do desktop" com a barra de filtros (`useFilters` no desktop, `PainelFiltros`), `.tabela` e a regra de 900 px.
- [ ] **Step 6: Commit** — `docs: layout do desktop, fase 2`.
