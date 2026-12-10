# Atualização automática do NewFocus desktop

## Intenção

O app desktop (Tauri, Windows e Linux) passa a receber e instalar versões novas por dentro do próprio
app, como o newage-client-rust. O release compila, assina e envia os pacotes da versão do
`package.json` (hoje 3.0.0) para a API em `https://pix.voltplus.com.br/api`, que já tem as rotas de
"Aplicações externas" (newfocus-pix-receiver): `apps/{slug}/latest.json`, `pacotes/...`,
`instalacoes` (token de atualização) e `versoes` (token de publicação).

## Objetivos

- Verificar ao abrir o app e avisar "Versão X disponível", com **Instalar e reiniciar**.
- **Verificar atualizações** na Configuração (só desktop), dizendo se está em dia ou se falhou.
- Registrar a instalação (identificador, versão, sistema, máquina, usuário) em segundo plano.
- `npm run desktop:release ["notas"]`: confere chaves/tokens e se a versão ainda não foi publicada,
  compila e assina `.deb` e `.exe` no Docker e envia à API.

## Fora do escopo

- Celular/tablet (Capacitor): nada muda.
- Aumentar a versão ou fazer commit/push no release (a versão é a do `package.json`).
- Assinatura Authenticode do `.exe`, macOS, AppImage no updater (a API aceita só `.deb` e `.exe`).

## Abordagens

1. **Plugin updater do Tauri + API própria (escolhida)**: igual ao newage-client-rust, servidor já
   pronto, assinatura do pacote conferida antes de instalar.
2. Baixar o instalador e abrir pelo opener: sem conferência de assinatura e sem instalação silenciosa.
3. Workflow do GitHub: o repositório não tem CI de desktop e os postos não alcançam releases privados.

## Decisões

- O updater só é ligado quando o build recebe `src-tauri/release.conf.json` (gerado pelo release,
  fora do git) com `plugins.updater` (chave pública e endpoint). `desktop:build` continua sem updater.
- O token de atualização vai embutido no binário (`option_env!("NEWFOCUS_UPDATER_TOKEN")`) e segue
  como `Authorization: Bearer` no `latest.json`, nos downloads e no registro, mais `X-Installation-Id`.
- Configuração em `.env.release.local` (já ignorado por `*.local`): `NEWFOCUS_UPDATER_TOKEN`,
  `NEWFOCUS_PUBLISH_TOKEN`, `UPDATER_BASE_URL` (padrão `https://pix.voltplus.com.br/api/apps/newfocus`),
  `UPDATER_KEY_FILE` (padrão `~/.tauri/newfocus.key`), `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
- Pendências não sincronizadas (as mesmas de `PENDENCIAS`) não bloqueiam: o diálogo de instalação
  avisa que ficam guardadas e serão enviadas depois. O banco fica em `app_local_data_dir`, que o
  instalador não apaga. *(Decisão do Claude.)*
- O slug `newfocus` é um palpite até o usuário informar o real.

## Para o construtor

- Postos com build sem updater instalam à mão, uma vez, o primeiro pacote com updater.
- Perder a chave privada impede atualizar os postos: guardar cópia fora da máquina.
