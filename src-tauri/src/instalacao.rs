//! Identifica esta instalação para o servidor de atualizações (docs/desktop.md). O envio é só
//! informativo: roda em segundo plano e nenhuma falha chega ao usuário.

use std::io;
use std::path::Path;
use std::time::Duration;

use tauri_plugin_http::reqwest;

/// Token de atualização da aplicação no servidor, embutido pelo `npm run desktop:release`.
pub const TOKEN: Option<&str> = option_env!("NEWFOCUS_UPDATER_TOKEN");

const TEMPO_LIMITE: Duration = Duration::from_secs(5);

/// Limite dos campos de texto no servidor.
const MAX_TEXTO: usize = 120;

const ARQUIVO_ID: &str = "installation-id";

#[derive(Debug, serde::Serialize)]
pub struct Registro {
  pub identificador: String,
  pub versao: String,
  pub sistema: String,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub maquina: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub usuario: Option<String>,
}

/// Lê o identificador guardado em `dir` ou cria um (também se o arquivo estiver corrompido).
pub fn carregar_ou_criar_id(dir: &Path) -> io::Result<String> {
  let caminho = dir.join(ARQUIVO_ID);
  if let Ok(salvo) = std::fs::read_to_string(&caminho)
    && let Ok(id) = uuid::Uuid::parse_str(salvo.trim())
  {
    return Ok(id.to_string());
  }
  let id = uuid::Uuid::new_v4().to_string();
  std::fs::create_dir_all(dir)?;
  std::fs::write(caminho, &id)?;
  Ok(id)
}

/// Endereço do registro, ao lado do `latest.json` configurado no updater.
pub fn url_registro(endpoint: &str) -> Option<String> {
  endpoint.strip_suffix("/latest.json").map(|base| format!("{base}/instalacoes"))
}

/// Texto vazio não vai (o servidor mantém o último valor que conhece) e o longo é cortado.
pub fn nao_vazio(texto: Option<String>) -> Option<String> {
  let texto = texto?;
  let texto = texto.trim();
  (!texto.is_empty()).then(|| texto.chars().take(MAX_TEXTO).collect())
}

pub fn sistema() -> String {
  format!("{} {}", std::env::consts::OS, std::env::consts::ARCH)
}

pub fn nome_maquina() -> Option<String> {
  let nome = if cfg!(windows) {
    std::env::var("COMPUTERNAME").ok()
  } else {
    std::fs::read_to_string("/etc/hostname").ok().or_else(|| std::env::var("HOSTNAME").ok())
  };
  nao_vazio(nome)
}

pub async fn enviar(url: &str, token: &str, registro: &Registro) -> Result<(), String> {
  reqwest::Client::builder()
    .timeout(TEMPO_LIMITE)
    .build()
    .map_err(|e| e.to_string())?
    .post(url)
    .bearer_auth(token)
    .header(reqwest::header::ACCEPT, "application/json")
    .header(reqwest::header::CONTENT_TYPE, "application/json")
    .body(serde_json::to_vec(registro).map_err(|e| e.to_string())?)
    .send()
    .await
    .and_then(reqwest::Response::error_for_status)
    .map(|_| ())
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod testes {
  use super::*;

  fn pasta_temporaria(nome: &str) -> std::path::PathBuf {
    let dir = std::env::temp_dir().join(format!("newfocus-instalacao-{nome}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    dir
  }

  #[test]
  fn id_criado_e_reaproveitado() {
    let dir = pasta_temporaria("persiste");
    let primeiro = carregar_ou_criar_id(&dir).unwrap();
    assert!(uuid::Uuid::parse_str(&primeiro).is_ok());
    assert_eq!(carregar_ou_criar_id(&dir).unwrap(), primeiro);
    std::fs::remove_dir_all(&dir).unwrap();
  }

  #[test]
  fn id_corrompido_e_recriado() {
    let dir = pasta_temporaria("corrompido");
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("installation-id"), "lixo").unwrap();
    let id = carregar_ou_criar_id(&dir).unwrap();
    assert!(uuid::Uuid::parse_str(&id).is_ok());
    assert_ne!(id, "lixo");
    assert_eq!(carregar_ou_criar_id(&dir).unwrap(), id);
    std::fs::remove_dir_all(&dir).unwrap();
  }

  #[test]
  fn url_registro_fica_ao_lado_do_manifesto() {
    assert_eq!(
      url_registro("https://x/api/apps/newfocus/latest.json").as_deref(),
      Some("https://x/api/apps/newfocus/instalacoes")
    );
    assert_eq!(url_registro("https://x/outro"), None);
  }

  #[test]
  fn texto_vazio_nao_vai_e_longo_e_cortado() {
    assert_eq!(nao_vazio(None), None);
    assert_eq!(nao_vazio(Some("  ".into())), None);
    assert_eq!(nao_vazio(Some(" ana ".into())).as_deref(), Some("ana"));
    assert_eq!(nao_vazio(Some("é".repeat(200))).unwrap().chars().count(), 120);
  }

  #[test]
  fn registro_leva_so_os_campos_combinados() {
    let registro = Registro {
      identificador: "6f1c2b1e-8a54-4c55-9d37-0d6a1f2b7c10".into(),
      versao: "3.0.0".into(),
      sistema: "linux x86_64".into(),
      maquina: Some("POSTO-01".into()),
      usuario: None,
    };
    assert_eq!(
      serde_json::to_value(registro).unwrap(),
      serde_json::json!({
        "identificador": "6f1c2b1e-8a54-4c55-9d37-0d6a1f2b7c10",
        "versao": "3.0.0",
        "sistema": "linux x86_64",
        "maquina": "POSTO-01",
      })
    );
  }
}
