//! Comandos chamados pelo `src/db/desktop.ts`. São `async` para rodar fora da thread
//! principal: um lote grande da sincronização não trava a janela.

use serde_json::{Map, Value};
use tauri::State;

use crate::db::{self, Alteracoes, Banco, Comando};

fn travar(banco: &Banco) -> Result<std::sync::MutexGuard<'_, rusqlite::Connection>, String> {
  banco.0.lock().map_err(|_| "banco indisponível".to_string())
}

#[tauri::command]
pub async fn db_query(banco: State<'_, Banco>, sql: String, values: Vec<Value>) -> Result<Vec<Map<String, Value>>, String> {
  let conn = travar(&banco)?;
  db::consultar(&conn, &sql, &values)
}

#[tauri::command]
pub async fn db_run(banco: State<'_, Banco>, sql: String, values: Vec<Value>) -> Result<Alteracoes, String> {
  let conn = travar(&banco)?;
  db::executar_um(&conn, &sql, &values)
}

#[tauri::command]
pub async fn db_execute(banco: State<'_, Banco>, sql: String) -> Result<(), String> {
  let conn = travar(&banco)?;
  db::executar_script(&conn, &sql)
}

#[tauri::command]
pub async fn db_batch(banco: State<'_, Banco>, comandos: Vec<Comando>) -> Result<(), String> {
  let mut conn = travar(&banco)?;
  db::executar_lote(&mut conn, &comandos)
}
