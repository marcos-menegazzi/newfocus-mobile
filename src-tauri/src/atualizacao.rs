//! Atualização automática (docs/desktop.md): só nos builds do `npm run desktop:release`, que
//! recebem `plugins.updater` (chave pública e endpoint) na configuração.

use std::time::Duration;

use tauri::{AppHandle, Manager};
use tauri_plugin_updater::UpdaterExt;

use crate::instalacao;

/// Versão nova anunciada pelo servidor.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InfoAtualizacao {
  versao_atual: String,
  versao: String,
  notas: Option<String>,
}

/// O build tem updater (chave pública e endpoint vieram na configuração do release).
pub fn configurado(config: &tauri::Config) -> bool {
  config.plugins.0.contains_key("updater")
}

fn id_instalacao(app: &AppHandle) -> Option<String> {
  let dir = app.path().app_config_dir().ok()?;
  instalacao::carregar_ou_criar_id(&dir)
    .inspect_err(|e| log::debug!("identificador da instalação indisponível: {e}"))
    .ok()
}

/// Para conectar ao servidor.
const LIMITE_CONEXAO: Duration = Duration::from_secs(15);
/// Sem receber nada: um download parado vira erro em vez de deixar "Instalando…" para sempre.
/// Não limita o total, que depende da velocidade da rede.
const LIMITE_LEITURA: Duration = Duration::from_secs(60);

/// Updater com o token da aplicação e o identificador da instalação (mandados também no download).
fn updater(app: &AppHandle) -> tauri_plugin_updater::Result<tauri_plugin_updater::Updater> {
  let mut builder = app
    .updater_builder()
    .configure_client(|cliente| cliente.connect_timeout(LIMITE_CONEXAO).read_timeout(LIMITE_LEITURA));
  if let Some(token) = instalacao::TOKEN {
    builder = builder.header("Authorization", format!("Bearer {token}"))?;
  }
  if let Some(id) = id_instalacao(app) {
    builder = builder.header("X-Installation-Id", id)?;
  }
  builder.build()
}

async fn procurar(app: &AppHandle) -> Result<Option<tauri_plugin_updater::Update>, String> {
  updater(app).map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())
}

/// Procura uma versão nova. `None`: em dia, ou este build não tem updater configurado.
#[tauri::command]
pub async fn check_update(app: AppHandle) -> Result<Option<InfoAtualizacao>, String> {
  if !configurado(app.config()) {
    return Ok(None);
  }
  Ok(procurar(&app).await?.map(|u| InfoAtualizacao {
    versao_atual: u.current_version,
    versao: u.version,
    notas: u.body,
  }))
}

/// Baixa, confere a assinatura, instala e reinicia o app.
#[tauri::command]
pub async fn install_update(app: AppHandle) -> Result<(), String> {
  if !configurado(app.config()) {
    return Err("Este build não tem atualização automática.".into());
  }
  let Some(update) = procurar(&app).await? else {
    return Err("Nenhuma versão nova disponível.".into());
  };
  update.download_and_install(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
  app.restart();
}

/// Informa o servidor de atualizações, em segundo plano e sem avisar de falhas.
#[tauri::command]
pub fn report_installation(app: AppHandle, usuario: Option<String>) {
  let Some(token) = instalacao::TOKEN else {
    return;
  };
  let url = app
    .config()
    .plugins
    .0
    .get("updater")
    .and_then(|config| config["endpoints"][0].as_str())
    .and_then(instalacao::url_registro);
  let (Some(url), Some(identificador)) = (url, id_instalacao(&app)) else {
    return;
  };
  let registro = instalacao::Registro {
    identificador,
    versao: app.package_info().version.to_string(),
    sistema: instalacao::sistema(),
    maquina: instalacao::nome_maquina(),
    usuario: instalacao::nao_vazio(usuario),
  };
  tauri::async_runtime::spawn(async move {
    if let Err(e) = instalacao::enviar(&url, token, &registro).await {
      log::debug!("registro da instalação falhou: {e}");
    }
  });
}
