# Atualização automática do desktop — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** o NewFocus desktop verifica, baixa e instala versões novas publicadas na API do pix-receiver, e `npm run desktop:release` compila, assina e publica a versão do `package.json`.

**Architecture:** plugin updater do Tauri, ligado só quando o build recebe `src-tauri/release.conf.json`; comandos Rust `check_update`, `install_update`, `report_installation` (cópia adaptada de `newage-client-rust/src-tauri/src/lib.rs` e `installation.rs`). No Vue, uma camada fina em `src/platform/atualizacao.ts` e um composable de estado compartilhado. O release é um script Node (porte de `newage-client-rust/tools/release/`) que usa o `scripts/build-desktop-docker.sh` existente.

**Tech Stack:** Tauri 2 (`tauri-plugin-updater`), Rust 2024, Vue 3 + Pinia, Vitest, Node 22 (`node --test`), Docker.

**Spec:** `docs/superpowers/specs/2026-12-10-atualizacao-desktop-design.md`

## Global Constraints

- Celular/tablet não mudam: snapshots `*.mobile.test.ts` não podem ser regravados.
- Updater só com `plugins.updater` na config; sem ela o plugin nem é registrado e `check_update` devolve `None`.
- Token embutido: `option_env!("NEWFOCUS_UPDATER_TOKEN")`; cabeçalhos `Authorization: Bearer <token>` e `X-Installation-Id: <uuid>`.
- Rotas da API, relativas a `UPDATER_BASE_URL` (padrão `https://pix.voltplus.com.br/api/apps/newfocus`): `GET /latest.json` (200/204), `POST /instalacoes`, `GET /versoes/{v}` (204 publicada, 404 não), `POST /versoes` multipart `pacote_deb`, `assinatura_deb`, `pacote_exe`, `assinatura_exe`, `notas` → 201 `{"versao": "..."}`.
- `.env.release.local` (já ignorado por `*.local`): `NEWFOCUS_UPDATER_TOKEN`, `NEWFOCUS_PUBLISH_TOKEN`, `UPDATER_BASE_URL`, `UPDATER_KEY_FILE` (padrão `~/.tauri/newfocus.key`), `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
- Textos em português; código, nomes e comentários seguem o estilo do projeto (pt-BR).

## Review Focus

- **Sem internet/servidor fora ao abrir:** a verificação automática falha em silêncio; a manual diz "Não foi possível verificar: …". Teste na Task 2.
- **Build sem updater (`desktop:build`):** nada aparece; "Verificar atualizações" diz "em dia". Teste na Task 2 (`check_update` → `null`).
- **Pendências não sincronizadas ao instalar:** o diálogo cita os motivos e permite seguir. Teste na Task 2.
- **Falha no download/instalação:** botão volta a ficar ativo e o erro vira toast, sem travar o app. Teste na Task 2.
- **Versão já publicada / token recusado:** o release para antes de compilar com mensagem clara. Teste na Task 3.

---

### Task 1: Updater e registro da instalação no Rust

**Files:**
- Modify: `src-tauri/Cargo.toml` (deps: `tauri-plugin-updater = "2"`, `uuid = { version = "1", features = ["v4"] }`)
- Create: `src-tauri/src/instalacao.rs`
- Create: `src-tauri/src/atualizacao.rs` (comandos)
- Modify: `src-tauri/src/lib.rs`
- Modify: `.gitignore` (`src-tauri/release.conf.json`)

**Interfaces:**
- Produces (comandos Tauri, argumentos em camelCase no `invoke`):
  - `check_update() -> Result<Option<InfoAtualizacao>, String>`, `InfoAtualizacao { versao_atual, versao, notas: Option<String> }` serializado em camelCase (`versaoAtual`, `versao`, `notas`).
  - `install_update() -> Result<(), String>`: baixa, confere assinatura, instala e chama `app.restart()`.
  - `report_installation(usuario: Option<String>)`: dispara em segundo plano; nunca falha.
- `instalacao.rs`: `pub const TOKEN: Option<&str>`, `carregar_ou_criar_id(dir: &Path) -> io::Result<String>` (arquivo `installation-id` em `app_config_dir`), `url_registro(endpoint: &str) -> Option<String>` (troca o sufixo `/latest.json` por `/instalacoes`), `nao_vazio(Option<String>) -> Option<String>` (trim, vazio → None, corta em 120 chars), `sistema() -> String` (`"{os} {arch}"`), `nome_maquina() -> Option<String>` (`COMPUTERNAME` no Windows, `/etc/hostname` no Linux), `async enviar(url, token, &Registro) -> Result<(), String>` com timeout de 5 s, usando `tauri_plugin_http::reqwest` (TLS nativo já usado no app).

- [ ] **Step 1: Testes em `instalacao.rs` (`#[cfg(test)]`)**
  - `id_criado_e_reaproveitado`: em diretório temporário, duas chamadas devolvem o mesmo UUID válido.
  - `id_corrompido_e_recriado`: arquivo com `"lixo"` → devolve UUID válido diferente de `"lixo"`.
  - `url_registro`: `"https://x/api/apps/newfocus/latest.json"` → `Some("https://x/api/apps/newfocus/instalacoes")`; `"https://x/outro"` → `None`.
  - `nao_vazio`: `Some("  ")` → `None`; `Some(" ana ")` → `Some("ana")`; 200 chars → 120.
- [ ] **Step 2:** `cargo test --manifest-path src-tauri/Cargo.toml instalacao` → falha (módulo inexistente).
- [ ] **Step 3: Implementar `instalacao.rs` e `atualizacao.rs`** seguindo `newage-client-rust/src-tauri/src/{installation.rs,lib.rs:494-590}`, sem o `window_state`. Em `lib.rs`: registrar o plugin updater só se `context.config().plugins.0.contains_key("updater")` (gerar `context` antes do builder) e acrescentar os três comandos ao `generate_handler!`.
- [ ] **Step 4:** `cargo test --manifest-path src-tauri/Cargo.toml` → PASS; `cargo clippy --manifest-path src-tauri/Cargo.toml` sem avisos novos.
- [ ] **Step 5: Commit** `feat(desktop): updater e registro da instalação no Rust`

### Task 2: Aviso, verificação e instalação no app

**Files:**
- Create: `src/platform/atualizacao.ts`, `src/composables/useAtualizacao.ts`, `src/composables/useAtualizacao.test.ts`
- Create: `src/components/desktop/AvisoAtualizacao.vue`
- Modify: `src/App.vue`, `src/views/ConfigView.vue`, `src/views/TelasDesktop.test.ts`

**Interfaces:**
- Consumes: comandos da Task 1; `PENDENCIAS`/`CONTAGEM_PENDENCIAS` (`src/db/pendencias.ts`); `useConfirm().confirmar`; `useToast().notify`; `ehDesktop()`.
- Produces:
  - `src/platform/atualizacao.ts`: `verificarAtualizacao(): Promise<InfoAtualizacao | null>`, `instalarAtualizacao(): Promise<void>`, `registrarInstalacao(usuario?: string): void` (todos via `invoke`; o último ignora erros) e `type InfoAtualizacao = { versaoAtual: string; versao: string; notas?: string | null }`.
  - `useAtualizacao()` (estado em módulo, compartilhado): `disponivel: Ref<InfoAtualizacao | null>`, `verificacao: Ref<null | { estado: 'verificando' | 'em-dia' } | { estado: 'falhou'; detalhe: string }>`, `instalando: Ref<boolean>`, `verificar(manual: boolean): Promise<void>`, `instalar(): Promise<void>`.

Comportamento:
- `verificar(false)` (ao abrir): erro é ignorado, `verificacao` fica `null`. `verificar(true)`: `em-dia` ou `falhou` com a mensagem. Chamada repetida enquanto `verificando` não chama `invoke` de novo.
- `instalar()`: conta as pendências; se houver, `confirmar({ title: 'Instalar a versão X?', message: '<motivos>\nEles ficam guardados e são enviados na próxima sincronização.', confirmLabel: 'Instalar e reiniciar' })`; cancelou → não instala. Erro → `notify(msg, 'error')` e `instalando` volta a `false`.
- `App.vue`: só com `ehDesktop()`, chama `verificar(false)` no `onMounted` e `registrarInstalacao(auth.usuario?.usuario)` num `watch` imediato do usuário. Renderiza `<AvisoAtualizacao v-if="desktop" />`.
- `AvisoAtualizacao.vue`: com `disponivel`, cartão fixo no canto inferior direito (`fixed bottom-4 right-4 z-[60] panel`), "Versão {versao} disponível", notas (se houver), botões **Depois** (esconde até a próxima abertura) e **Instalar e reiniciar** (`disabled` + "Instalando…" durante `instalando`).
- `ConfigView.vue`: na célula "Versão do app", só com `useDesktop()`, botão `btn btn-secondary` **Verificar atualizações** (`verificar(true)`) e, abaixo, `meta` com "Verificando…", "Você está na versão mais recente." ou "Não foi possível verificar: {detalhe}"; com `disponivel`, "Versão {versao} disponível" e botão **Instalar e reiniciar**.

- [ ] **Step 1: Testes em `useAtualizacao.test.ts`** (mock de `@tauri-apps/api/core` como em `src/db/desktop.test.ts`; mock de `../db/connection` `query`):
  - `verificação ao abrir ignora erro`: `invoke` rejeita → `verificacao.value === null`, `disponivel.value === null`.
  - `verificação manual sem versão nova diz em dia`: `invoke` resolve `null` → `{ estado: 'em-dia' }`.
  - `verificação manual com erro mostra o motivo`: rejeita `'sem rede'` → `{ estado: 'falhou', detalhe: 'sem rede' }`.
  - `versão nova fica disponível`: resolve `{ versaoAtual: '3.0.0', versao: '3.0.1' }` → `disponivel.value.versao === '3.0.1'`.
  - `instala sem pendências sem perguntar`: contagens 0 → `invoke('install_update')` chamado, `confirmar` não.
  - `com pendências pergunta e respeita o cancelar`: contagem de pedidos 2, `confirmar` → `false` → `install_update` não chamado; mensagem contém `'Pedidos abertos ou pendentes de sincronização'`.
  - `falha na instalação avisa e libera o botão`: `install_update` rejeita `'assinatura inválida'` → `notify('assinatura inválida', 'error')`, `instalando.value === false`.
- [ ] **Step 2:** `npx vitest run src/composables/useAtualizacao.test.ts` → FAIL.
- [ ] **Step 3:** implementar `atualizacao.ts` e `useAtualizacao.ts`.
- [ ] **Step 4:** mesmo comando → PASS.
- [ ] **Step 5:** em `TelasDesktop.test.ts`, no teste da Configuração, conferir que o botão "Verificar atualizações" existe; implementar `AvisoAtualizacao.vue`, `App.vue` e `ConfigView.vue`.
- [ ] **Step 6:** `npm test` e `npm run type-check` → tudo passa, sem regravar snapshot `*.mobile.test.ts` (o mobile da Configuração precisa continuar igual).
- [ ] **Step 7: Commit** `feat(desktop): aviso e instalação de atualizações`

### Task 3: `npm run desktop:release` e documentação

**Files:**
- Create: `scripts/release/publicar.mjs`, `scripts/release/publicar.test.mjs`, `scripts/release/release.mjs`
- Modify: `scripts/build-desktop-docker.sh`, `package.json` (scripts `desktop:release` e `test:release`), `docs/desktop.md`

**Interfaces:**
- `publicar.mjs` (porte de `newage-client-rust/tools/release/publish.mjs`, mensagens com `NEWFOCUS_*`): `conferirAntesDeCompilar({ baseUrl, tokenAtualizacao, tokenPublicacao, versao })`, `enviarVersao({ baseUrl, tokenPublicacao, versao, notas, arquivos })` onde `arquivos` é `{ pacote_deb, assinatura_deb, pacote_exe, assinatura_exe }` → caminhos.
- `build-desktop-docker.sh`: aceita `--config <arquivo>` após o alvo e o repassa ao `tauri build`; repassa ao container, se definidos, `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, `NEWFOCUS_UPDATER_TOKEN`; copia também `*.sig` para `dist-desktop/` (apagando os antigos).
- `release.mjs` `["notas"]`: versão = `package.json`.version; lê config (`.env.release.local` + ambiente); exige `https://`, os dois tokens e a chave (`UPDATER_KEY_FILE` e `.pub`); testa a senha com `npx tauri signer sign` num arquivo temporário; `conferirAntesDeCompilar`; grava `src-tauri/release.conf.json` (`bundle.createUpdaterArtifacts: true`, `plugins.updater.pubkey`, `endpoints: ["<base>/latest.json"]`); roda `bash scripts/build-desktop-docker.sh todos --config src-tauri/release.conf.json`; confere `dist-desktop/NewFocus_<v>_amd64.deb(.sig)` e `NewFocus_<v>_x64-setup.exe(.sig)`; `enviarVersao`. Não muda versão, não faz commit.

- [ ] **Step 1:** portar `publish.test.mjs` para `scripts/release/publicar.test.mjs` com os nomes novos: token de atualização recusado (401) → erro citando `NEWFOCUS_UPDATER_TOKEN`; versão já publicada (204) → `'a versão 3.0.0 já foi publicada'`; 413 → mensagem de tamanho; 422 → erros de validação juntados; 201 com versão diferente → erro; envio manda os quatro campos e `Authorization: Bearer`.
- [ ] **Step 2:** `node --test scripts/release/` → FAIL.
- [ ] **Step 3:** implementar `publicar.mjs`; `node --test scripts/release/` → PASS.
- [ ] **Step 4:** implementar `release.mjs`, ajustar o script Docker e o `package.json`. Conferir `bash -n scripts/build-desktop-docker.sh` e `npm run desktop:release` sem `.env.release.local` → para com "defina NEWFOCUS_UPDATER_TOKEN…" antes de compilar.
- [ ] **Step 5:** `docs/desktop.md`: seção "Atualização automática" (chaves com `npx tauri signer generate -w ~/.tauri/newfocus.key`, guarda da chave, `.env.release.local`, `npm run desktop:release`, primeira instalação manual, o que é enviado no registro).
- [ ] **Step 6: Commit** `feat(desktop): release com publicação no servidor de atualizações`
