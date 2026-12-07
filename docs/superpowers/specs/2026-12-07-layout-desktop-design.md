# Layout próprio para o desktop

Data: 2026-12-07

## Intenção

O app desktop (Tauri, Windows e Linux) hoje é o layout do celular dentro de uma coluna de 896 px
(`max-w-4xl` em `AppShell.vue`), com o menu fixo à esquerda. Num monitor Full HD sobram ~750 px
vazios, e várias ações ficam escondidas atrás de "⋯ Mais ações", folhas (Sheet) e abas, como no
celular.

O desktop deve ter um layout próprio, pensado para monitor e mouse:

- aproveitar a largura: mais conteúdo lado a lado (exemplo do usuário: na etapa Produtos do pedido,
  vários produtos lado a lado em vez de um cartão por linha);
- ações visíveis e utilizáveis direto na tela, em vez de escondidas em menus e folhas.

O layout do celular deve ser **preservado absolutamente**.

## Metas

- Desktop com layout próprio em todas as telas, entregue em três fases (abaixo).
- Etapa Produtos do pedido em grade de vários produtos, com a lista "No pedido" visível ao lado.
- Ações principais de cada tela visíveis como botões com texto, não atrás de "⋯" ou de folhas.

## Fora do escopo

- Qualquer mudança no celular ou no tablet, inclusive no tablet deitado (≥ 1024 px), que hoje já
  mostra o menu fixo. Ele continua exatamente como está.
- Mudanças de regra de negócio, de sincronização, de SOAP ou de banco.
- Novos recursos (ordenação de colunas, atalhos de teclado, edição em lote). Podem vir depois.
- Mudar o fluxo do pedido: as quatro etapas (Cliente, Produtos, Pagamento, Revisão) continuam.

## O que seria um fracasso, mesmo funcionando

- Qualquer diferença visual no app do celular ou do tablet.
- Lógica de negócio duplicada entre uma versão desktop e uma mobile da mesma tela.
- Cartões e linhas de texto esticados de ponta a ponta do monitor (texto ilegível, botões longe do
  conteúdo). Usar a largura é pôr mais coisas lado a lado, não esticar as que existem.

## Restrições

- O layout desktop vale **só no app Tauri** (`ehDesktop()`), decidido com o usuário. Nunca por
  largura de tela.
- A janela do Tauri pode ser reduzida até 480 × 600 (`tauri.conf.json`). O layout desktop precisa
  funcionar estreito: grades com `auto-fill` e painéis laterais que só aparecem a partir de uma
  largura mínima.
- Abaixo de 1024 px o desktop hoje usa o layout de celular (barra inferior, menu em gaveta). Isso
  continua: dentro do desktop, as regras novas se combinam com os breakpoints.
- Tailwind 4 e Vue 3, sem bibliotecas novas.

## Abordagens consideradas

**A. Mesmas telas, com um modo desktop ligado só no Tauri.** (Escolhida pelo usuário.)
No início do app, `main.ts` põe a classe `desktop` no `<html>` quando `ehDesktop()`. Uma variante
do Tailwind (`desk:`) aplica estilos só sob essa classe. Onde a estrutura muda de verdade, um bloco
com `v-if` lido de um composable (`useDesktop()`) mostra a versão desktop. A lógica continua única.
Custo: templates mais densos. Por isso as partes desktop maiores viram componentes próprios.

**B. Telas desktop separadas** (`NovoPedidoDesktop.vue` etc.), com a lógica comum extraída para
composables. Rejeitada: extrair a lógica do `NovoPedidoView.vue` (2.100 linhas) mexe justamente no
mobile que deve ficar intacto, e toda correção passaria a ser feita em dois lugares.

## Decisões de como construir

### Mecanismo

- `main.ts`: `if (ehDesktop()) document.documentElement.classList.add('desktop')`, antes de montar o app.
- `style.css`: `@custom-variant desk (&:where(.desktop, .desktop *));`.
- `src/composables/useDesktop.ts`: devolve `ehDesktop()` (constante durante a execução) para `v-if`.
- Toda mudança visível só no desktop fica atrás de `desk:` (classes) ou de `v-if="desktop"`
  (estrutura). Uma classe já existente nunca é editada ou removida para servir o desktop: só se
  acrescenta `desk:` ao lado. Assim o celular recebe o mesmo DOM e o mesmo CSS efetivo de hoje.
- Componentes novos só do desktop ficam em `src/components/desktop/`.

### Base (AppShell, Sheet)

- Conteúdo: sem o limite de 896 px no desktop. Largura útil até ~1600 px, com respiro lateral maior
  (`desk:px-6`). Formulários continuam com largura de leitura (ver Fase 3).
- Barra do topo: as telas podem passar ações desktop para um slot novo (`desktop-actions`), exibido
  como botões com ícone e texto, no lugar de botões só de ícone ou de "⋯".
- Rodapé fixo (`#footer`): no desktop os botões ficam alinhados à direita com largura natural, em vez
  de ocupar a linha toda.
- Filtros que hoje abrem numa folha (Clientes, Pedidos, Produtos, Histórico, Agenda, Metas): no
  desktop ficam numa barra de filtros acima da lista, sempre visível, sem a folha e sem o botão
  Filtros. Os filtros e as funções usadas são os mesmos (`useFilters`). Decisão de quem escreveu
  este documento: no desktop, cada filtro se aplica assim que muda, sem o botão "Aplicar filtros"
  (que existe no celular porque a folha cobre a lista).
- Folhas que sobrevivem no desktop (ajustar item, selecionar cliente etc.) já viram diálogo central
  em telas `sm`. Não muda.

### Fase 1: base e Novo Pedido

- Ações do pedido ("⋯ Mais ações" → folha): no desktop, botões na barra do topo. Ações desabilitadas
  aparecem desabilitadas, com o motivo em `title`. Ações de exclusão ficam separadas à direita.
- Etapas: a faixa de etapas continua igual.
- Etapa 1 (Cliente e condições): os painéis ficam em 2 colunas.
- Etapa 2 (Produtos):
  - busca, campo de busca e grupo numa linha só;
  - resultados numa grade de cartões (`auto-fill`, mínimo ~17 rem por cartão), cada cartão com os
    mesmos dados e controles do celular (quantidade, unidade, Adicionar/Atualizar, ajuste, Excluir,
    observação);
  - a partir de ~1280 px de janela, o painel "No pedido" fica fixo à direita (~22 rem) com os itens,
    o total e o botão para a próxima etapa, e a alternância Buscar / No pedido some. Abaixo disso, a
    alternância continua como no celular.

  ```
  [Buscar produto.............] [Descrição|Código] [Grupo ▾]
  ┌Produto A────┐ ┌Produto B────┐ ┌Produto C────┐ │ No pedido (3)
  │R$ 12,50     │ │R$ 8,90      │ │R$ 31,00     │ │ Produto B  2×  17,80
  │[Qtd][+ Adic]│ │[Qtd][+ Adic]│ │[Qtd][+ Adic]│ │ …
  └─────────────┘ └─────────────┘ └─────────────┘ │ Total R$ 245,00
  ```
- Etapa 3 (Pagamento): os painéis ficam em 2 colunas.
- Etapa 4 (Revisão): duas colunas, com cliente e itens à esquerda e totais, observações e a ação de
  finalizar à direita.

### Fase 2: listas

- Clientes e Produtos (consulta): grade de cartões (`auto-fill`), com as ações de cada cliente
  (Títulos, Extrato, Garantias) sempre visíveis no cartão.
- Pedidos, Títulos do cliente e Histórico de vendas: tabela com colunas (número, cliente, data,
  valor, status…), uma linha por registro, e as ações da linha visíveis na própria linha. Sem
  ordenação. Em Pedidos, a linha leva NF-e/DANFE, Boleto, Reenviar e a caixa Marcar, com as mesmas
  condições de hoje (`motivoNfe`, `motivoBoleto`, status `V`), e clicar na linha abre o pedido.
  Abaixo de ~900 px de janela, a tabela volta à lista de cartões.
- Agenda: grade de cartões por atendimento, com as ações visíveis.
- A rolagem progressiva (`useListaProgressiva`) e o "Carregar mais" continuam como estão.

### Fase 3: demais telas

- Início: painel de indicadores e atalhos lado a lado, e a lista de pendências ao lado.
- Cadastro de cliente: seções em 2 colunas, com largura máxima de ~1100 px.
- Metas: cartões em grade.
- OS, Diário, Despesas, Sincronizar, Configurações, Produto, Título e Venda: largura de leitura
  (~960 px, centralizada) e, onde houver seções independentes, 2 colunas.
- Login: não muda.

### Verificação

- **Celular, antes e depois:** antes de começar, capturas de tela das telas principais num emulador
  Android que já tem o NewFocus instalado e logado no servidor de teste (há `Pixel_API_36`,
  `Pixel_10_Pro` e `Medium_Phone`; descobrir qual pelo `adb shell pm list packages`), em retrato e
  paisagem. Depois de cada fase, as mesmas capturas, que devem ficar idênticas. Também capturas num
  AVD de tablet deitado, criado para isso (o usuário autorizou), porque o tablet não pode mudar.
- **Revisão do diff:** toda linha de template ou CSS alterada fora de `desk:`, `v-if="desktop"` e
  `components/desktop/` precisa de justificativa (extrair componente sem mudar o DOM do celular).
- **Desktop:** `npm run desktop:dev`, logado no servidor de teste. Conferir cada tela em 1920 px,
  1366 px e na janela mínima (480 px).
- `npm run type-check` e `npm test` passam.
- Atualizar `docs/desktop.md` com o modo desktop (`desk:`, `useDesktop`, `components/desktop/`).

## O que fica com quem constrói

- Valores exatos de largura de cartão, colunas das tabelas e pontos de quebra, dentro do que está
  acima.
- Quais partes do `NovoPedidoView.vue` viram componente, desde que o DOM do celular não mude.
- A ordem das telas dentro de cada fase.
