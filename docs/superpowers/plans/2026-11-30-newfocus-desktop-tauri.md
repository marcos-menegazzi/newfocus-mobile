# NewFocus Desktop (Tauri) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Empacotar o app Vue/Capacitor atual como app desktop para Windows 10/11 x64 e Linux x64 com Tauri v2, substituindo o app Electron, sem mudar o comportamento no Android/iOS.

**Architecture:** O `dist/` do Vite roda na webview do Tauri. Um módulo `src/platform/` detecta o desktop (`isTauri()`) e concentra os adaptadores: HTTP via `@tauri-apps/plugin-http`, PDFs via `plugin-fs` + `plugin-opener`. O SQLite passa a ser servido por comandos Rust (`rusqlite`, bundled) chamados por `src/db/desktop.ts`. Cada desvio do desktop fica atrás de `ehDesktop()`. Os caminhos do mobile continuam os mesmos.

**Tech Stack:** Tauri 2 (`@tauri-apps/cli` ^2.13, `@tauri-apps/api` ^2, `plugin-http` ^2.9, `plugin-fs` ^2, `plugin-opener` ^2, `tauri-plugin-single-instance`), Rust + `rusqlite` (feature `bundled`), Vue 3, Vite, Vitest, jsPDF.

**Spec:** `docs/superpowers/specs/2026-11-30-newfocus-desktop-tauri-design.md`

## Global Constraints

- O mobile não muda: `npm test` e `npm run build` continuam passando, e todo código novo de desktop fica atrás de `ehDesktop()`.
- Tauri v2. `identifier`: `br.com.newfocus.desktop`. `productName`: `NewFocus`. `version`: lida de `../package.json`.
- Alvos de build: Windows x64 NSIS (WebView2 via bootstrapper) e Linux x64 `.deb` + AppImage.
- Banco do desktop: arquivo `newfocus.db` em `app_data_dir()`. Não há importação do WebSQL do Electron.
- Comandos Rust do banco: `db_query`, `db_run`, `db_execute`, `db_batch`.
- Impressão do pedido no desktop em A4. O mobile segue em 57 mm.
- Usuário OS (`snos = 'S'`) não entra no desktop. Mensagem: `O módulo de OS não está disponível na versão desktop. Use o aplicativo no celular.`
- Geolocalização no desktop: grava `0,0` sem chamar a API.
- Janela: `title` "NewFocus", 1280×800, mínimo 480×600, `maximized: true`.
- Textos para o usuário em português. Commits em português, curtos, no estilo do repo.

## Review Focus

1. **Sincronização longa:** o servidor SOAP leva até ~110 s em comandos pesados. No desktop, o timeout de leitura tem que seguir o `readTimeout` passado (120 s no SOAP), não um padrão curto. Teste na Task 4.
2. **Reimprimir com o PDF aberto no Windows:** o leitor de PDF trava o arquivo. Gravar de novo `pedido123.pdf` falharia, então cada impressão usa um nome único. Teste na Task 5.
3. **Ida e volta de valores no SQLite:** acentos (`Joaçaba`), `NULL`, inteiros grandes (códigos `DOUBLE(10,0)`) e decimais precisam voltar com o tipo que o JS espera. Um lote da sincronização que falhe no meio não pode deixar metade gravada. Testes na Task 2.
4. **Pedido longo:** 80+ itens ou observação longa precisam quebrar página em A4 e repetir o cabeçalho da tabela. O Electron original transbordava. Teste na Task 6.
5. **Servidor do cliente em host/porta arbitrários:** o SOAP força `https://` e o host é digitado pelo usuário, possivelmente com porta (`servidor:8443`). O escopo do `plugin-http` tem que aceitar qualquer host https. Verificação manual na Task 9.

---

### Task 1: Esqueleto Tauri + detecção de plataforma

**Files:**
- Create: `src-tauri/` (via `tauri init`), `src-tauri/capabilities/default.json`, `src/platform/index.ts`, `src/platform/index.test.ts`
- Modify: `package.json`, `vite.config.ts`, `.gitignore`

**Interfaces:**
- Produces: `ehDesktop(): boolean` (`isTauri()` de `@tauri-apps/api/core`); `temHttpNativo(): boolean` (`ehDesktop() || Capacitor.isNativePlatform()`), ambos em `src/platform/index.ts`. Plugins Rust registrados: http, fs, opener, single-instance.

- [ ] **Step 1: Escrever o teste que falha** em `src/platform/index.test.ts`:

```ts
const tauri = vi.hoisted(() => ({ isTauri: vi.fn(() => false) }))
vi.mock('@tauri-apps/api/core', () => tauri)
const cap = vi.hoisted(() => ({ isNativePlatform: vi.fn(() => false) }))
vi.mock('@capacitor/core', () => ({ Capacitor: cap }))
import { ehDesktop, temHttpNativo } from './index'

it('desktop quando roda dentro do Tauri', () => {
  tauri.isTauri.mockReturnValue(true)
  expect(ehDesktop()).toBe(true)
  expect(temHttpNativo()).toBe(true)
})
it('no navegador não é desktop nem tem HTTP nativo', () => {
  tauri.isTauri.mockReturnValue(false); cap.isNativePlatform.mockReturnValue(false)
  expect(ehDesktop()).toBe(false)
  expect(temHttpNativo()).toBe(false)
})
it('no Android/iOS tem HTTP nativo sem ser desktop', () => {
  tauri.isTauri.mockReturnValue(false); cap.isNativePlatform.mockReturnValue(true)
  expect(ehDesktop()).toBe(false)
  expect(temHttpNativo()).toBe(true)
})
```

- [ ] **Step 2: Instalar as dependências JS**

```bash
npm i @tauri-apps/api@^2 @tauri-apps/plugin-http@^2 @tauri-apps/plugin-fs@^2 @tauri-apps/plugin-opener@^2
npm i -D @tauri-apps/cli@^2
```

Rodar `npx vitest run src/platform/index.test.ts`. Esperado: FAIL, módulo `./index` não existe.

- [ ] **Step 3: Implementar `src/platform/index.ts`** com as duas funções acima.

- [ ] **Step 4: Rodar o teste.** `npx vitest run src/platform/index.test.ts`. Esperado: PASS.

- [ ] **Step 5: Gerar o `src-tauri`**

```bash
npx tauri init --ci --app-name NewFocus --window-title NewFocus \
  --frontend-dist ../dist --dev-url http://localhost:5173 \
  --before-dev-command "npm run dev" --before-build-command "npm run build"
cd src-tauri
cargo add tauri-plugin-http tauri-plugin-fs tauri-plugin-opener serde_json
cargo add serde --features derive
cargo add rusqlite --features bundled
cargo add tauri-plugin-single-instance --target 'cfg(any(target_os = "windows", target_os = "linux"))'
cd .. && npx tauri icon resources/icon.png
```

- [ ] **Step 6: Configurar `src-tauri/tauri.conf.json`**: `productName` "NewFocus", `identifier` "br.com.newfocus.desktop", `version` "../package.json", a janela `main` com os valores de Global Constraints, `bundle.targets` `["nsis", "deb", "appimage"]` e `app.security.csp` `null` (a página só carrega conteúdo local, como no Electron).

- [ ] **Step 7: Registrar os plugins em `src-tauri/src/lib.rs`.** O single-instance vem primeiro. O callback dele faz `unminimize()` + `set_focus()` na janela `main`. Depois vêm `tauri_plugin_http::init()`, `tauri_plugin_fs::init()` e `tauri_plugin_opener::init()`.

- [ ] **Step 8: Criar `src-tauri/capabilities/default.json`** para a janela `main` com:
  - `core:default`
  - `http:default` com `allow: [{ "url": "https://*" }, { "url": "https://*:*" }]`
  - `fs:allow-mkdir`, `fs:allow-write-file`, `fs:allow-exists` e `fs:allow-remove`, com escopo `$APPCACHE/pdf` e `$APPCACHE/pdf/**`
  - `opener:allow-open-url`
  - `opener:allow-open-path` com escopo `$APPCACHE/pdf/**`

- [ ] **Step 9: Ajustar o projeto.**
  - `vite.config.ts`: `clearScreen: false` e `server.strictPort: true`.
  - `package.json`: scripts `"tauri": "tauri"`, `"desktop:dev": "tauri dev"` e `"desktop:build": "tauri build"`.
  - `.gitignore`: `src-tauri/target`.

- [ ] **Step 10: Verificar.** `npm test` deve passar inteiro. `npm run desktop:dev` deve abrir uma janela maximizada "NewFocus" com a tela de login. Nesta etapa o banco ainda é o jeep-sqlite da webview. Rodar o app uma segunda vez deve focar a janela existente em vez de abrir outra.

- [ ] **Step 11: Commit**

```bash
git add package.json package-lock.json vite.config.ts .gitignore src/platform src-tauri
git commit -m "Desktop: esqueleto Tauri e detecção de plataforma"
```

---

### Task 2: Banco SQLite em Rust

**Files:**
- Create: `src-tauri/src/db.rs` (lógica pura + testes `#[cfg(test)]`), `src-tauri/src/comandos.rs`
- Modify: `src-tauri/src/lib.rs`

**Interfaces:**
- Produces (Rust, `db.rs`):
  - `pub struct Banco(pub Mutex<Connection>)`
  - `#[derive(Serialize)] #[serde(rename_all = "camelCase")] pub struct Alteracoes { pub changes: usize, pub last_id: i64 }`
  - `#[derive(Deserialize)] pub struct Comando { pub statement: String, pub values: Vec<serde_json::Value> }`
  - `pub fn abrir(caminho: &Path) -> Result<Connection, String>`: cria a pasta pai, `PRAGMA journal_mode = WAL`, `busy_timeout` de 5 s
  - `pub fn consultar(conn: &Connection, sql: &str, valores: &[Value]) -> Result<Vec<Map<String, Value>>, String>`
  - `pub fn executar_um(conn: &Connection, sql: &str, valores: &[Value]) -> Result<Alteracoes, String>`
  - `pub fn executar_script(conn: &Connection, sql: &str) -> Result<(), String>` (`execute_batch`)
  - `pub fn executar_lote(conn: &mut Connection, comandos: &[Comando]) -> Result<(), String>` (uma transação; desfaz tudo se algum comando falhar)
- Produces (comandos Tauri, nomes de argumento como o JS envia):
  - `db_query { sql, values } -> Vec<Map>`
  - `db_run { sql, values } -> Alteracoes`
  - `db_execute { sql } -> ()`
  - `db_batch { comandos } -> ()`

Conversão JSON→SQLite: `null`→Null, `bool`→Integer 0/1, número inteiro→Integer, outro número→Real, string→Text. Array ou objeto vira erro `"valor não suportado"`. SQLite→JSON: Integer→número, Real→número, Text→string, Null→null, Blob→string UTF-8 lossy (as colunas `BLOB` do schema só recebem texto). Os erros do SQLite voltam como `String` com a mensagem do rusqlite.

- [ ] **Step 1: Escrever os testes que falham** em `db.rs` (`#[cfg(test)] mod tests`, sempre com `Connection::open_in_memory()`):
  - `consulta_devolve_tipos_do_js`: tabela `t(i INTEGER, r DOUBLE(10,2), s CHAR(40), n CHAR(1), c DOUBLE(10,0))`. Inserir `[7, 1.5, "Joaçaba", null, 12345678901]` por `executar_um`. `consultar("SELECT * FROM t")` devolve `{"i":7,"r":1.5,"s":"Joaçaba","n":null,"c":12345678901}`.
  - `run_devolve_changes_e_last_id`: dois INSERTs numa tabela com `id INTEGER PRIMARY KEY`. O segundo devolve `Alteracoes { changes: 1, last_id: 2 }`.
  - `bool_vira_inteiro`: inserir `true` e ler `1`.
  - `script_executa_varios_comandos`: `executar_script("CREATE TABLE a(x); CREATE TABLE b(y);")` cria as duas tabelas.
  - `lote_desfaz_tudo_se_um_falhar`: um lote com um INSERT válido e um INSERT numa tabela inexistente devolve `Err`. Depois, `SELECT COUNT(*)` da tabela válida devolve 0.
  - `lote_grava_tudo`: 3000 INSERTs num lote resultam em `COUNT(*) = 3000`.
  - `erro_de_sql_vira_mensagem`: `consultar("SELEC 1")` devolve `Err` contendo `syntax error`.
  - `array_nao_suportado`: o valor `[1,2]` devolve `Err("valor não suportado")`.

- [ ] **Step 2: Rodar os testes.** `cargo test --manifest-path src-tauri/Cargo.toml`. Esperado: FAIL (funções inexistentes).

- [ ] **Step 3: Implementar `db.rs`** com as assinaturas acima. Em `executar_lote`, usar `conn.transaction()` + `prepare_cached` por comando.

- [ ] **Step 4: Rodar os testes de novo.** Esperado: PASS.

- [ ] **Step 5: Criar `comandos.rs`** com os quatro `#[tauri::command]`. Cada um recebe `State<Banco>`, trava o mutex e delega para `db.rs`. Em `lib.rs`, no `setup`: abrir `app.path().app_data_dir()?.join("newfocus.db")` com `db::abrir`, chamar `app.manage(Banco(Mutex::new(conn)))` e registrar os quatro comandos em `invoke_handler`.

- [ ] **Step 6: Verificar.** `cargo test --manifest-path src-tauri/Cargo.toml` passa. `npm run desktop:dev` abre sem erro. O arquivo `~/.local/share/br.com.newfocus.desktop/newfocus.db` passa a existir.

- [ ] **Step 7: Commit**

```bash
git add src-tauri
git commit -m "Desktop: banco SQLite via comandos Rust"
```

---

### Task 3: Banco do app usando o SQLite do Rust no desktop

**Files:**
- Create: `src/db/lote.ts`, `src/db/desktop.ts`, `src/db/desktop.test.ts`, `src/db/connection.desktop.test.ts`
- Modify: `src/db/connection.ts`, `src/main.ts`

**Interfaces:**
- Consumes: comandos `db_query`/`db_run`/`db_execute`/`db_batch` (Task 2); `ehDesktop()` (Task 1); `upgradeSchema(query, execute)` de `src/db/upgrade.ts`; `SCHEMA_SQL` de `src/db/schema.ts`; `VERSAO_COMPILACAO` de `src/lib/appInfo.ts`.
- Produces (`src/db/desktop.ts`):
  - `queryDesktop<T>(sql: string, values?: unknown[]): Promise<T[]>`
  - `runDesktop(sql: string, values?: unknown[]): Promise<{ changes: number; lastId?: number }>`
  - `runBatchDesktop(comandos: Comando[]): Promise<void>`: uma chamada `db_batch` por lote de `LOTE_MAX` (2000), mesma semântica do mobile
  - `executeDesktop(sql: string): Promise<void>`
  - `abrirDesktop(): Promise<void>`: `executeDesktop(SCHEMA_SQL)`, depois `upgradeSchema(queryDesktop, executeDesktop)`, depois `runDesktop('UPDATE usuario SET versao = ?', [VERSAO_COMPILACAO])`

  Em todos, valores `undefined` viram `null` antes do `invoke`. `LOTE_MAX` (2000) e a interface `Comando` saem de `connection.ts` para um módulo novo, `src/db/lote.ts`. `connection.ts` e `desktop.ts` importam de lá (evita import circular), e `connection.ts` reexporta `Comando`, porque os serviços de sync já importam de lá.

- [ ] **Step 1: Escrever os testes que falham** em `src/db/desktop.test.ts`, com o mock `vi.mock('@tauri-apps/api/core', () => ({ invoke }))`:
  - `queryDesktop('SELECT ?', [undefined, 1])` chama `invoke('db_query', { sql: 'SELECT ?', values: [null, 1] })` e devolve o que o invoke devolveu.
  - `runDesktop` devolve `{ changes: 1, lastId: 5 }` quando o invoke devolve isso.
  - `runBatchDesktop` com 4500 comandos faz 3 chamadas `db_batch` (2000, 2000, 500). Com 0 comandos não chama nada.
  - `abrirDesktop` chama primeiro `db_execute` com `SCHEMA_SQL` e por último `db_run` com `UPDATE usuario SET versao = ?` e `[VERSAO_COMPILACAO]`.

- [ ] **Step 2: Escrever os testes que falham** em `src/db/connection.desktop.test.ts`. Mocks: `../platform` com `ehDesktop: () => true`; `./desktop` com spies; `@capacitor-community/sqlite` cujo `SQLiteConnection` lança ao ser construído.
  - `query`, `run`, `runBatch` e `execute` de `connection.ts` delegam para as funções `*Desktop` correspondentes, depois de `abrirDesktop` ter sido chamado exatamente uma vez, mesmo com duas chamadas concorrentes.
  - `saveWebDb()` resolve sem construir `SQLiteConnection`. No Tauri, `Capacitor.getPlatform()` devolve `'web'` e hoje cairia no jeep-sqlite.
  - `resetDb()` executa os `DROP TABLE` e o `SCHEMA_SQL` via `executeDesktop`.

- [ ] **Step 3: Rodar os testes.** `npx vitest run src/db/desktop.test.ts src/db/connection.desktop.test.ts`. Esperado: FAIL.

- [ ] **Step 4: Implementar `src/db/desktop.ts`.** Em `connection.ts`:
  - `initDb` usa `abrirDesktop` em vez de `doInitDb` quando `ehDesktop()`. Isso também pula `importLegacyDatabase`.
  - `run`, `query`, `runBatch` e `execute` fazem `await initDb()` e delegam quando `ehDesktop()`.
  - `saveWebDb` retorna cedo quando `ehDesktop()`.

  Em `main.ts`, chamar `jeepSqlite(window)` só quando `!ehDesktop()`.

- [ ] **Step 5: Verificar.** `npm test` passa inteiro. Em `npm run desktop:dev`, a tela de login abre. Com `sqlite3 ~/.local/share/br.com.newfocus.desktop/newfocus.db .tables`, as tabelas do schema aparecem.

- [ ] **Step 6: Commit**

```bash
git add src/db src/main.ts
git commit -m "Desktop: app usa o SQLite do Tauri"
```

---

### Task 4: HTTP pelo Tauri (SOAP, horário, ReceitaWS)

**Files:**
- Create: `src/platform/http.ts`, `src/platform/http.test.ts`
- Modify: `src/services/soap.ts`, `src/services/sync/gate.ts`, `src/services/receitaWs.ts`

**Interfaces:**
- Consumes: `ehDesktop()` e `temHttpNativo()` (Task 1).
- Produces: `http: { get(o: HttpOptions): Promise<HttpResponse>; post(o: HttpOptions): Promise<HttpResponse> }` em `src/platform/http.ts`, com os tipos `HttpOptions`/`HttpResponse` de `@capacitor/core`.
  - Fora do desktop, delega para `CapacitorHttp.get/post` com o **mesmo objeto**. Assim os testes atuais, que mockam `CapacitorHttp`, continuam valendo.
  - No desktop, chama `fetch` de `@tauri-apps/plugin-http` com `method`, `headers`, `body` (o `data`; se não for string, `JSON.stringify`), `connectTimeout` e `signal: AbortSignal.timeout(o.readTimeout ?? 120000)`.
  - A resposta vira `{ status, headers, url, data }`. `data` vem por `JSON.parse` do texto quando `responseType === 'json'` ou o `content-type` contém `application/json`; se o parse falhar, fica o texto cru. Caso contrário, `data` é o texto.
  - Um timeout (`TimeoutError`/`AbortError`) vira `new Error('Request timed out')`, que o regex `/timed? ?out/i` de `soap.ts` já reconhece.

- [ ] **Step 1: Escrever os testes que falham** em `src/platform/http.test.ts`. Mocks: `@tauri-apps/api/core` com `isTauri` controlável, `@tauri-apps/plugin-http` com `fetch` spy, `@capacitor/core` com `CapacitorHttp.get/post` spies.
  - No desktop, `http.post({ url, headers: { 'Content-Type': 'text/xml' }, data: '<x/>', connectTimeout: 15000, readTimeout: 120000 })` chama `fetch(url, objectContaining({ method: 'POST', body: '<x/>', connectTimeout: 15000 }))` e devolve `{ status: 200, data: '<ok/>' }` para uma resposta `text/xml`.
  - No desktop, uma resposta com `content-type: application/json` e corpo `{"time":"10:59:00"}` devolve `data.time === '10:59:00'`, mesmo sem `responseType`.
  - No desktop, `readTimeout: 120000` resulta num `signal` que **não** aborta antes de 60 s. Usar fake timers: avançar 60 s e ver que o fetch não foi abortado (Review Focus 1).
  - No desktop, um fetch que rejeita com `DOMException('...', 'TimeoutError')` faz `http.post` rejeitar com uma mensagem que casa com `/timed? ?out/i`.
  - Fora do desktop, `http.get(o)` chama `CapacitorHttp.get` com o próprio `o`, e o `fetch` do Tauri não é chamado.

- [ ] **Step 2: Rodar o teste.** `npx vitest run src/platform/http.test.ts`. Esperado: FAIL.

- [ ] **Step 3: Implementar `src/platform/http.ts`.** Trocar `CapacitorHttp.post/get` por `http.post/get` em `soap.ts` e `gate.ts`. Em `receitaWs.ts`, trocar `Capacitor.isNativePlatform()` por `temHttpNativo()` e `CapacitorHttp.get` por `http.get`. No desktop, o JSONP por iframe não roda.

- [ ] **Step 4: Verificar.** `npx vitest run src/platform/http.test.ts` passa, e `npm test` passa inteiro sem mudar `soap.test.ts`, `receitaWs.test.ts` e `sync/sincronizar.test.ts`. Em `npm run desktop:dev`, login num servidor real e sincronização completa funcionam.

- [ ] **Step 5: Commit**

```bash
git add src/platform/http.ts src/platform/http.test.ts src/services/soap.ts src/services/sync/gate.ts src/services/receitaWs.ts
git commit -m "Desktop: requisições HTTP pelo Tauri"
```

---

### Task 5: PDFs e links no desktop + limpeza ao sair

**Files:**
- Create: `src/platform/arquivos.ts`, `src/platform/arquivos.test.ts`
- Modify: `src/services/files.ts`, `src/services/sair.ts`

**Interfaces:**
- Consumes: `ehDesktop()` (Task 1); as permissões de fs/opener da Task 1.
- Produces (`src/platform/arquivos.ts`):
  - `nomePdfUnico(base: string, agora?: Date): string`: devolve `${base}-AAAAMMDDHHmmss.pdf`, na hora local
  - `abrirPdfLocal(nome: string, dados: Uint8Array): Promise<void>`: `mkdir('pdf', { baseDir: BaseDirectory.AppCache, recursive: true })`, `writeFile('pdf/' + nome, dados, { baseDir: AppCache })` e `openPath(await join(await appCacheDir(), 'pdf', nome))`
  - `abrirUrlExterna(url: string): Promise<void>`: `openUrl(url)`
  - `apagarPdfsLocais(): Promise<void>`: se `exists('pdf', { baseDir: AppCache })`, faz `remove('pdf', { baseDir: AppCache, recursive: true })`

- [ ] **Step 1: Escrever os testes que falham** em `src/platform/arquivos.test.ts`, com mocks de `@tauri-apps/plugin-fs`, `@tauri-apps/plugin-opener` e `@tauri-apps/api/path`:
  - `nomePdfUnico('pedido123', new Date(2026, 10, 30, 9, 5, 7))` devolve `'pedido123-20261130090507.pdf'`.
  - Duas chamadas com instantes separados por 1 s dão nomes diferentes (Review Focus 2).
  - `abrirPdfLocal('a.pdf', bytes)` cria a pasta, grava `pdf/a.pdf` com os mesmos bytes e chama `openPath('<appcache>/pdf/a.pdf')`, nessa ordem.
  - `apagarPdfsLocais()` remove `pdf` com `recursive: true` quando existe, e não chama `remove` quando não existe.

- [ ] **Step 2: Escrever os testes que falham** para as integrações, no arquivo de teste mais próximo existente ou em `src/services/files.test.ts` e `src/services/sair.test.ts`. Mock de `../platform` com `ehDesktop: () => true` e de `../platform/arquivos`:
  - `openPdf('https://srv/x/danfe.pdf')` chama `abrirUrlExterna` com a mesma URL.
  - `limparAparelho()` chama `resetDb` e depois `apagarPdfsLocais`.

- [ ] **Step 3: Rodar os testes.** `npx vitest run src/platform/arquivos.test.ts src/services/files.test.ts src/services/sair.test.ts`. Esperado: FAIL.

- [ ] **Step 4: Implementar.**
  - `files.ts`: `openPdf` começa com `if (ehDesktop()) return abrirUrlExterna(url)`.
  - `sair.ts`: `apagarPdfs` começa com `if (ehDesktop()) return apagarPdfsLocais()`.

- [ ] **Step 5: Verificar.** Os testes passam e `npm test` passa inteiro. Em `npm run desktop:dev`, o link "Fale conosco" da tela de login e o DANFE/boleto de um pedido abrem no navegador padrão.

- [ ] **Step 6: Commit**

```bash
git add src/platform/arquivos.ts src/platform/arquivos.test.ts src/services/files.ts src/services/sair.ts src/services/*.test.ts
git commit -m "Desktop: PDFs e links externos"
```

---

### Task 6: Impressão do pedido em A4 no desktop

**Files:**
- Create: `src/services/pedido/imprimirA4.ts`, `src/services/pedido/imprimirA4.test.ts`, `src/services/pedido/imprimir.test.ts`
- Modify: `src/services/pedido/imprimir.ts`

**Interfaces:**
- Consumes: `abrirPdfLocal` e `nomePdfUnico` (Task 5); `ehDesktop()` (Task 1); `formatReal`, `formatNumero` e `mudadata` de `src/lib/format.ts`.
- Produces:
  - Em `imprimir.ts`: `export interface CabecalhoImpressao`, `export interface ItemImpressao` (hoje locais) e `export function totaisImpressao(cab: CabecalhoImpressao, itens: ItemImpressao[]): { bruto: number; desconto: number; total: number; peso: number; quantidade: number }`. `gerarPdfPedido` (57 mm) passa a usar `totaisImpressao`.
  - Em `imprimirA4.ts`: `gerarPdfPedidoA4(numpedido: string | number, cab: CabecalhoImpressao, itens: ItemImpressao[]): jsPDF`.

Layout A4 (retrato, mm, margem 15, helvetica 10). Segue o conteúdo do `imprimirA4.js` original e corrige a falta de quebra de página:
1. `cab.fantasia` (negrito 14)
2. `PEDIDO {n} - Data: {mudadata(data)}` (negrito 12)
3. `{codcliente} - {cliente || razao} - {cidade} {estado}`
4. `{endereco}, {numero}, {bairro}` (só as partes preenchidas)
5. `Tab. Preço: {tabela_nome || tabela} - Cond. Pgto: {condicao} - Operação: {operacao}` (só as partes preenchidas)
6. Tabela com as colunas `Produto` (`{codigo} - {produto}`, quebra em 100 mm), `Valor Unit.` (alinhado à direita em x=140), `Quant.` (direita, x=160) e `Valor Total` (direita, x=195). Linha de 5 mm por linha de texto.
7. Resumo: `Itens: {quantidade}`, `Bruto: R$ {bruto}`, `Desconto: R$ {desconto}`, `Total: R$ {total}` (negrito), `Peso: {peso} kg` e `Ret. Sucata: {retsuc} kg` (só se `retsuc > 0`).
8. `Obs.: {obsped}` na largura útil (só se houver texto).
9. Linha de assinatura centralizada, com `Assinatura` embaixo.

Quebra de página quando o próximo bloco passa de y = 297 − 15 − 8. A página nova repete o cabeçalho da tabela se ainda houver itens. Rodapé `Pedido {n} - página {i}/{total}` à direita em todas as páginas.

- [ ] **Step 1: Escrever os testes que falham** em `imprimir.test.ts`:
  - `totaisImpressao` com itens `{qtd:2, vlunit:10, peso:1.5}` e `{qtd:1, vlunit:5, peso:null}` e `cab.total = 22` devolve `{ bruto: 25, desconto: 3, total: 22, peso: 3, quantidade: 3 }`.

  E em `imprimirA4.test.ts`, lendo o texto com `doc.output()` (jsPDF sem compressão):
  - Com 3 itens: 1 página, e o texto contém `PEDIDO 123`, `Valor Unit.` e `Assinatura`.
  - Com `retsuc: 0` não aparece `Ret. Sucata`. Com `retsuc: 12` aparece.
  - Com `obsped: ''` não aparece `Obs.:`.
  - Com 80 itens: `doc.getNumberOfPages() >= 2`, `Valor Unit.` aparece pelo menos uma vez por página e o texto contém `página 2/` (Review Focus 4).
  - Com observação de 3000 caracteres e 40 itens, o PDF é gerado sem exceção e tem mais páginas que o mesmo pedido sem observação.

- [ ] **Step 2: Rodar os testes.** `npx vitest run src/services/pedido/imprimir.test.ts src/services/pedido/imprimirA4.test.ts`. Esperado: FAIL.

- [ ] **Step 3: Implementar** `totaisImpressao` e `gerarPdfPedidoA4`. Em `imprimirPedido`, quando `ehDesktop()`: gerar com `gerarPdfPedidoA4` e chamar `abrirPdfLocal(nomePdfUnico(\`pedido${numpedido}\`), new Uint8Array(doc.output('arraybuffer')))`. Os caminhos nativo e web ficam como estão.

- [ ] **Step 4: Verificar.** Os testes passam e `npm test` passa inteiro. Em `npm run desktop:dev`, imprimir um pedido abre o PDF A4 no leitor padrão. Imprimir de novo com o PDF ainda aberto abre um segundo arquivo, sem erro.

- [ ] **Step 5: Commit**

```bash
git add src/services/pedido
git commit -m "Desktop: impressão do pedido em A4"
```

---

### Task 7: Regras do desktop — login de OS, GPS e barra inferior

**Files:**
- Create: `src/composables/useTeclado.test.ts`
- Modify: `src/stores/auth.ts`, `src/stores/login.test.ts`, `src/services/agenda.ts`, `src/services/agenda.test.ts`, `src/composables/useTeclado.ts`

**Interfaces:**
- Consumes: `ehDesktop()` (Task 1).
- Produces: `export const OS_NO_DESKTOP = 'O módulo de OS não está disponível na versão desktop. Use o aplicativo no celular.'` em `src/stores/auth.ts`.

- [ ] **Step 1: Escrever os testes que falham.**
  - `login.test.ts` (mock de `../platform` com `ehDesktop` controlável): com `ehDesktop() === true` e a resposta do `P_LGWEB` trazendo `snos = 'S'`, `auth.login(...)` rejeita com `OS_NO_DESKTOP`, a tabela `usuario` continua vazia e `auth.loggedIn` fica `false`. Com `snos = 'N'` no desktop, o login funciona.
  - `agenda.test.ts` (mesmo mock, padrão `false`): com `ehDesktop() === true`, o check-in grava a visita com `latitude = 0` e `longitude = 0`, e `gps.getCurrentPosition` não é chamado.
  - `useTeclado.test.ts`: montar um componente que usa `useTeclado`. Com `ehDesktop() === true`, baixar `window.innerHeight` de 800 para 400 e disparar `resize` mantém `tecladoAberto === false`. Com `ehDesktop() === false`, o mesmo cenário dá `true`.

- [ ] **Step 2: Rodar os testes.** `npx vitest run src/stores/login.test.ts src/services/agenda.test.ts src/composables/useTeclado.test.ts`. Esperado: FAIL nos casos novos.

- [ ] **Step 3: Implementar.**
  - `auth.login`: depois de `parseLogin` e antes de qualquer gravação, `if (ehDesktop() && r.snos === 'S') throw new Error(OS_NO_DESKTOP)`.
  - `posicao()` em `agenda.ts`: retorna `{ latitude: 0, longitude: 0 }` quando `ehDesktop()`.
  - `useTeclado`: no desktop, não registra listeners e devolve `tecladoAberto` sempre `false`.

- [ ] **Step 4: Verificar.** Os testes passam e `npm test` passa inteiro.

- [ ] **Step 5: Commit**

```bash
git add src/stores src/services/agenda.ts src/services/agenda.test.ts src/composables
git commit -m "Desktop: bloqueia OS, sem GPS e sem detecção de teclado"
```

---

### Task 8: Layout responsivo para tela larga

**Files:**
- Create: `src/composables/useTelaLarga.ts`, `src/composables/useTelaLarga.test.ts`
- Modify: `src/components/AppShell.vue`, `src/components/AppShell.test.ts`, `src/components/Sidebar.vue`, `src/components/BottomNav.vue`, `src/style.css`, mais as telas que a revisão visual (Step 6) apontar

**Interfaces:**
- Produces:
  - `LARGURA_LARGA = 1024`
  - `useTelaLarga(): { telaLarga: Readonly<Ref<boolean>> }`, em `src/composables/useTelaLarga.ts`. Usa `matchMedia('(min-width: 1024px)')`, acompanha o evento `change` e devolve `false` quando não há `matchMedia`.
  - Prop `fixo?: boolean` em `Sidebar.vue`.

Comportamento com `telaLarga`:
- O `AppShell` sempre renderiza `<Sidebar fixo />`, inclusive nas telas com `back`, e nunca renderiza a `BottomNav`.
- O conteúdo ganha `padding-left` igual à largura do menu (272 px). Cabeçalho, `main` e rodapé passam de `max-w-2xl` para `max-w-4xl`.
- O `Sidebar` com `fixo` fica à esquerda, sempre visível. Não tem backdrop nem botão "Fechar menu", não é `inert`, usa `<aside aria-label="Menu">` sem `role="dialog"`/`aria-modal` e não registra overlay.
- Sem `telaLarga`, tudo fica como hoje.

Hover: em `style.css`, cada classe com `active:bg-*`/`active:text-*` (`btn-*`, `icon-btn`, `.app-bar .icon-btn`, `.app-bar .btn-secondary`, `link`, `list-row`) ganha o `hover:` equivalente com a mesma cor. Os itens do Sidebar ganham `hover:bg-brand-500` quando não são a tela atual. O `hover:` do Tailwind 4 só se aplica em dispositivos com mouse, então o toque não muda.

- [ ] **Step 1: Escrever os testes que falham.**
  - `useTelaLarga.test.ts`: com `matchMedia` mockado devolvendo `matches: true`, `telaLarga` é `true`; depois de disparar `change` com `matches: false`, vira `false`; sem `window.matchMedia`, é `false`.
  - `AppShell.test.ts` (o `montar` ganha parâmetros `back` e `larga`, com `matchMedia` mockado):
    - larga e `back: true`: existe `aside[aria-label="Menu"]`, não existe botão `Fechar menu` nem `[role="dialog"]`, e não existe `nav[aria-label="Principal"]`
    - larga e `back: false`: também sem `nav[aria-label="Principal"]`
    - estreita e `back: false`: existe `nav[aria-label="Principal"]`, como hoje

- [ ] **Step 2: Rodar os testes.** `npx vitest run src/composables/useTelaLarga.test.ts src/components/AppShell.test.ts`. Esperado: FAIL nos casos novos.

- [ ] **Step 3: Implementar** `useTelaLarga`, as mudanças no `AppShell` e o modo `fixo` do `Sidebar`.

- [ ] **Step 4: Rodar os testes de novo.** Esperado: PASS, e `npm test` inteiro passa.

- [ ] **Step 5: Adicionar os estados de hover** em `style.css` e nos itens do `Sidebar`.

- [ ] **Step 6: Revisão visual.** Com `npm run dev` e o Playwright em 1280×800 e em 390×844, conferir: login, início, clientes, cadastro de cliente, produtos, pedidos, novo pedido (com itens e com a folha de item aberta), agenda, metas e sincronizar. Em 390×844 nada pode mudar em relação à `main`. Em 1280×800, corrigir o que ficar quebrado ou esticado demais com classes `lg:` na própria tela (ex.: formulário em duas colunas com `lg:grid lg:grid-cols-2 lg:gap-x-4`). Registrar no ledger cada tela alterada.

- [ ] **Step 7: Commit**

```bash
git add src/composables/useTelaLarga.ts src/composables/useTelaLarga.test.ts src/components src/style.css src/views
git commit -m "Layout responsivo para tela larga"
```

---

### Task 9: Build Windows/Linux, CI e documentação

**Files:**
- Create: `.github/workflows/desktop.yml`, `docs/desktop.md`

**Interfaces:**
- Consumes: tudo das Tasks 1–8.

- [ ] **Step 1: Criar `.github/workflows/desktop.yml`**, disparado por `workflow_dispatch` e por push de tag `desktop-v*`, com matriz:
  - `windows-latest`: `npx tauri build --bundles nsis`
  - `ubuntu-22.04`: instala `libwebkit2gtk-4.1-dev librsvg2-dev patchelf build-essential libssl-dev libxdo-dev`, roda `cargo test --manifest-path src-tauri/Cargo.toml` e depois `npx tauri build --bundles deb,appimage`

  Passos comuns: `actions/checkout`, `actions/setup-node` (Node 22, cache npm), `dtolnay/rust-toolchain@stable`, `Swatinem/rust-cache` (workspaces `src-tauri -> target`), `npm ci`, `npm test`, build e `actions/upload-artifact` de `src-tauri/target/release/bundle/**`. Não publica release.

- [ ] **Step 2: Escrever `docs/desktop.md`** com:
  - pré-requisitos (Rust stable, Node 22; no Linux, os pacotes acima)
  - comandos `npm run desktop:dev` e `npm run desktop:build`
  - onde ficam os dados (Linux `~/.local/share/br.com.newfocus.desktop/`, Windows `%LOCALAPPDATA%\br.com.newfocus.desktop\`)
  - **orientação de migração:** sincronizar todos os pedidos no app Electron antes de instalar o novo, porque os dados do app antigo não são importados
  - aviso do SmartScreen enquanto o instalador não for assinado

- [ ] **Step 3: Teste de fumaça no Linux.** Rodar `npm run desktop:build`, instalar o `.deb` gerado e conferir cada item:
  - login num servidor do cliente digitado **com porta** (ex.: `servidor:8443`, Review Focus 5) e num sem porta
  - sincronização completa sem timeout
  - criar pedido e imprimir (A4)
  - abrir DANFE/boleto
  - consultar CNPJ no cadastro de cliente
  - agenda: registrar visita
  - "Fale conosco" abre no navegador
  - fechar e reabrir: os dados continuam
  - abrir o app duas vezes: foca a mesma janela
  - sair da conta: `~/.cache/br.com.newfocus.desktop/pdf` some e o banco volta vazio
  - login de usuário OS mostra a mensagem `OS_NO_DESKTOP`
  - janela maximizada: menu lateral fixo, sem barra inferior; reduzida para menos de 1024 px: volta o layout do celular

- [ ] **Step 4: Teste de fumaça no Windows 10/11 x64.** Com o instalador NSIS do artefato do CI, repetir a lista do Step 3.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/desktop.yml docs/desktop.md
git commit -m "Desktop: build Windows/Linux e documentação"
```
