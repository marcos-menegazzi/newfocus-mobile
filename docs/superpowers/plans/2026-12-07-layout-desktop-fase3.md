# Layout desktop, fase 3 (demais telas) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No app desktop, as telas que não são listas nem o pedido deixam de ser uma coluna de celular esticada: Início e Cadastro de cliente em duas colunas, Objetivos em grade e as demais telas com largura de leitura, sem mudar nada no celular.

**Architecture:** Mesmo mecanismo das fases 1 e 2: só classes `desk:` novas, `DesktopGrupo` (div no desktop, nada no celular) para colunas e um utilitário `leitura` para a largura de leitura. Nenhuma classe existente é editada.

**Tech Stack:** Vue 3.5, Tailwind 4 (`@utility`, variante `desk:`), Vitest + jsdom, banco de teste sql.js (`src/test/sqlite`).

**Spec:** docs/superpowers/specs/2026-12-07-layout-desktop-design.md (seção "Fase 3: demais telas")

## Global Constraints

- O layout desktop vale só no app Tauri (`ehDesktop()`), nunca por largura de tela.
- Celular e tablet: nenhuma diferença visual (snapshots do DOM sem `desk:` e capturas do emulador idênticas).
- Uma classe existente nunca é editada ou removida para o desktop: só se acrescenta `desk:...`, `DesktopGrupo` ou `v-if` com `useDesktop()`.
- Janela mínima 480 × 600: duas colunas só a partir de `xl` (1280 px de janela); abaixo, uma coluna.
- Largura de leitura ~960 px centralizada (`leitura` = `max-width: 60rem; margin-inline: auto`); Cadastro de cliente até ~1100 px (`desk:max-w-[70rem] desk:mx-auto`); Início até 1280 px (`desk:max-w-[80rem] desk:mx-auto`).
- Login não muda.

## Review Focus

1. **Janela entre 1024 e 1279 px:** as telas com duas colunas ficam em uma coluna, sem cartões espremidos. Teste: as colunas só têm classes `xl:` (Tasks 3–4).
2. **Cadastro de cliente com erros:** o resumo "Faltam N campos" e o aviso continuam acima das colunas, na largura toda do formulário, e o foco no campo com erro funciona (o campo continua no DOM). Teste na Task 3.
3. **Objetivos com um item só ou com detalhe aberto:** o cartão aberto mostra Quantidade/Faltante/% sem estourar o cartão. Teste na Task 5 (o detalhe aparece dentro do `li` da grade).
4. **Início sem pedidos:** o estado vazio "Nenhum pedido ainda" ocupa a coluna da direita. Teste na Task 4.
5. **Telas de OS sem conexão:** o estado de erro continua aparecendo dentro da largura de leitura. Coberto pelo snapshot do celular e pelo teste de largura da Task 2.

---

### Task 1: Proteções do celular para as demais telas

**Files:**
- Create: `src/views/TelasMobile.mobile.test.ts` (+ snapshot gerado)

- [ ] **Step 1:** Escrever snapshots (`semDesk`) do HTML no celular de Início, Cadastro de cliente (novo), Produto, Título, Venda, Sincronizar, Configuração, Visão geral (OS), Diário e Despesas, com o mesmo esquema de mocks de `ListasMobile.mobile.test.ts` (vue-router, Sidebar, banco de teste; serviços de OS e indicadores mockados com dados fixos; data fixa 2026-12-07).
- [ ] **Step 2:** Rodar `npx vitest run src/views/TelasMobile.mobile.test.ts` → passa e grava os snapshots (nunca regravar depois).
- [ ] **Step 3:** Capturas "antes" do emulador (celular, celular-paisagem, tablet, tablet-retrato): Início, Cadastro novo, Produto, Título, Venda, Sincronizar, Configuração e Objetivos.
- [ ] **Step 4:** Commit `test: DOM do celular das demais telas antes da fase 3`.

### Task 2: Largura de leitura

**Files:**
- Modify: `src/style.css` (utilitário `leitura`)
- Modify: `src/views/{ProdutoView,TituloView,VendaView,SyncView,ConfigView,OsView,DiarioView,DespesasView}.vue` (`desk:leitura` no `div.page`)
- Test: `src/views/TelasDesktop.test.ts`

- [ ] **Step 1: Teste que falha:** no desktop (useDesktop mockado `true`), cada uma das oito telas tem `div.page` com a classe `desk:leitura`; o CSS (`src/style.css`, lido do disco) define `@utility leitura` com `max-width: 60rem` e `margin-inline: auto`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar o teste e o snapshot do celular → PASS.
- [ ] **Step 5:** Commit `feat(desktop): largura de leitura nas telas de detalhe e de OS`.

### Task 3: Duas colunas onde há seções independentes, e Cadastro de cliente

**Files:**
- Modify: `src/views/{ProdutoView,SyncView,ConfigView,OsView,DespesasView,CadastroClienteView}.vue`
- Test: `src/views/TelasDesktop.test.ts`

Colunas (a partir de `xl`, `DesktopGrupo class="xl:grid xl:grid-cols-2 gap-4 items-start space-y-4 xl:space-y-0"`, cada coluna `DesktopGrupo class="space-y-4 min-w-0"` quando tiver mais de uma seção):
- Produto: dados do produto + Observação | Estoque + Preços.
- Sincronizar: painel de sincronização | Aguardando envio + Restaurar.
- Configuração: Servidor | informações (`dl`) + aviso de importação.
- OS (Visão geral): painel Hoje | Últimos lançamentos.
- Despesas: dados da despesa | Foto da nota fiscal.
- Cadastro de cliente: `div.page` com `desk:max-w-[70rem] desk:mx-auto`; Documento + Informações | Endereço + Contato. Avisos e o resumo de erros ficam acima das colunas.
- Título, Venda e Diário: uma coluna (seções em sequência, não independentes).

- [ ] **Step 1: Testes que falham:** no desktop, em cada tela acima as seções de cada lado estão em colunas diferentes de um mesmo grid `xl:grid`; no Cadastro, o resumo de erros (após salvar vazio) fica fora do grid (Review Focus 2).
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Rodar os testes desktop e os snapshots do celular → PASS.
- [ ] **Step 5:** Commit `feat(desktop): duas colunas nas telas de detalhe e no cadastro de cliente`.

### Task 4: Início

**Files:**
- Modify: `src/views/HomeView.vue`
- Test: `src/views/TelasDesktop.test.ts`

- [ ] **Step 1: Teste que falha:** no desktop, `div.page` tem `desk:max-w-[80rem]`; Conta, indicadores e atalhos ficam na coluna da esquerda e "Últimos pedidos" (inclusive o estado vazio, Review Focus 4) na da direita, de um grid `xl:grid`.
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar com `DesktopGrupo`. O aviso de importação fica acima.
- [ ] **Step 4:** Rodar → PASS, snapshot do celular intacto.
- [ ] **Step 5:** Commit `feat(desktop): início em duas colunas`.

### Task 5: Objetivos em grade

**Files:**
- Modify: `src/views/MetasView.vue`
- Test: `src/views/TelasDesktop.test.ts`

- [ ] **Step 1: Teste que falha:** no desktop, a lista do modo Gráfico tem `desk:grade-cartoes`; abrir um item mostra Quantidade/Faltante dentro do `li` (Review Focus 3).
- [ ] **Step 2:** Rodar → FAIL.
- [ ] **Step 3:** Implementar (`desk:grade-cartoes` e respiro interno no `ul`; resumo continua acima).
- [ ] **Step 4:** Rodar → PASS; snapshot "Objetivos" de `ListasMobile.mobile.test.ts` intacto.
- [ ] **Step 5:** Commit `feat(desktop): objetivos em grade`.

### Task 6: Verificação e documentação

- [ ] **Step 1:** Prévia desktop (Playwright) de cada tela em 1440 px e 1100 px; conferir as colunas e a largura de leitura.
- [ ] **Step 2:** Capturas "depois" no emulador nas quatro configurações; `scripts/capturas-mobile.sh comparar` → todas iguais.
- [ ] **Step 3:** `npm run desktop:build` → .deb e .exe.
- [ ] **Step 4:** `docs/desktop.md`: parágrafo da fase 3 e o utilitário `leitura`.
- [ ] **Step 5:** `npx vue-tsc --noEmit -p tsconfig.app.json` e `npx vitest run` → tudo passa. Commit `docs(desktop): layout das demais telas (fase 3)`.
