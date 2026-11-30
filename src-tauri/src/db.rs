//! SQLite do app desktop. Mesma superfície que o app usa do plugin SQLite no celular:
//! consulta, comando único, script e lote em transação.

use std::path::Path;
use std::sync::Mutex;

use std::time::Duration;

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

pub struct Banco(pub Mutex<Connection>);

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Alteracoes {
  pub changes: usize,
  pub last_id: i64,
}

#[derive(Debug, Deserialize)]
pub struct Comando {
  pub statement: String,
  pub values: Vec<Value>,
}

fn erro(e: rusqlite::Error) -> String {
  e.to_string()
}

/// JSON vindo do JS → valor do SQLite.
fn para_sql(v: &Value) -> Result<SqlValue, String> {
  Ok(match v {
    Value::Null => SqlValue::Null,
    Value::Bool(b) => SqlValue::Integer(i64::from(*b)),
    Value::Number(n) => match n.as_i64() {
      Some(i) => SqlValue::Integer(i),
      None => SqlValue::Real(n.as_f64().ok_or("valor não suportado")?),
    },
    Value::String(s) => SqlValue::Text(s.clone()),
    Value::Array(_) | Value::Object(_) => return Err("valor não suportado".into()),
  })
}

fn parametros(valores: &[Value]) -> Result<Vec<SqlValue>, String> {
  valores.iter().map(para_sql).collect()
}

/// Valor do SQLite → JSON para o JS. As colunas BLOB do schema só recebem texto.
fn para_json(v: ValueRef<'_>) -> Value {
  match v {
    ValueRef::Null => Value::Null,
    ValueRef::Integer(i) => Value::from(i),
    ValueRef::Real(f) => serde_json::Number::from_f64(f).map_or(Value::Null, Value::Number),
    ValueRef::Text(t) | ValueRef::Blob(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
  }
}

pub fn abrir(caminho: &Path) -> Result<Connection, String> {
  if let Some(pasta) = caminho.parent() {
    std::fs::create_dir_all(pasta).map_err(|e| e.to_string())?;
  }
  let conn = Connection::open(caminho).map_err(erro)?;
  conn.busy_timeout(Duration::from_secs(5)).map_err(erro)?;
  conn.query_row("PRAGMA journal_mode = WAL", [], |_| Ok(())).map_err(erro)?;
  Ok(conn)
}

pub fn consultar(conn: &Connection, sql: &str, valores: &[Value]) -> Result<Vec<Map<String, Value>>, String> {
  let mut st = conn.prepare(sql).map_err(erro)?;
  let colunas: Vec<String> = st.column_names().map(|c| c.to_string()).collect();
  let mut linhas = st.query(params_from_iter(parametros(valores)?)).map_err(erro)?;
  let mut saida = Vec::new();
  while let Some(linha) = linhas.next().map_err(erro)? {
    let mut obj = Map::with_capacity(colunas.len());
    for (i, nome) in colunas.iter().enumerate() {
      obj.insert(nome.clone(), para_json(linha.get_ref(i).map_err(erro)?));
    }
    saida.push(obj);
  }
  Ok(saida)
}

pub fn executar_um(conn: &Connection, sql: &str, valores: &[Value]) -> Result<Alteracoes, String> {
  let changes = conn.execute(sql, params_from_iter(parametros(valores)?)).map_err(erro)?;
  Ok(Alteracoes { changes, last_id: conn.last_insert_rowid() })
}

pub fn executar_script(conn: &Connection, sql: &str) -> Result<(), String> {
  conn.execute_batch(sql).map_err(erro)
}

/// Todos os comandos numa transação: se um falhar, nenhum fica gravado.
pub fn executar_lote(conn: &mut Connection, comandos: &[Comando]) -> Result<(), String> {
  let tx = conn.transaction().map_err(erro)?;
  for c in comandos {
    let mut st = tx.prepare_cached(&c.statement).map_err(erro)?;
    st.execute(params_from_iter(parametros(&c.values)?)).map_err(erro)?;
  }
  tx.commit().map_err(erro)
}

#[cfg(test)]
mod tests {
  use super::*;
  use serde_json::json;

  fn banco() -> Connection {
    Connection::open_in_memory().unwrap()
  }

  fn contar(conn: &Connection, tabela: &str) -> i64 {
    let linhas = consultar(conn, &format!("SELECT COUNT(*) AS n FROM {tabela}"), &[]).unwrap();
    linhas[0]["n"].as_i64().unwrap()
  }

  #[test]
  fn consulta_devolve_tipos_do_js() {
    let conn = banco();
    executar_script(&conn, "CREATE TABLE t (i INTEGER, r DOUBLE(10,2), s CHAR(40), n CHAR(1), c DOUBLE(10,0))").unwrap();
    executar_um(
      &conn,
      "INSERT INTO t VALUES (?, ?, ?, ?, ?)",
      &[json!(7), json!(1.5), json!("Joaçaba"), Value::Null, json!(12345678901i64)],
    )
    .unwrap();

    let linhas = consultar(&conn, "SELECT * FROM t", &[]).unwrap();
    let l = &linhas[0];
    assert_eq!(l["i"], json!(7));
    assert_eq!(l["r"], json!(1.5));
    assert_eq!(l["s"], json!("Joaçaba"));
    assert_eq!(l["n"], Value::Null);
    // DOUBLE tem afinidade REAL: volta 12345678901.0, o mesmo número para o JS.
    assert_eq!(l["c"].as_f64(), Some(12345678901.0));
  }

  #[test]
  fn consulta_com_parametros() {
    let conn = banco();
    executar_script(&conn, "CREATE TABLE t (s TEXT); INSERT INTO t VALUES ('a'), ('b');").unwrap();
    let linhas = consultar(&conn, "SELECT s FROM t WHERE s = ?", &[json!("b")]).unwrap();
    assert_eq!(linhas.len(), 1);
    assert_eq!(linhas[0]["s"], json!("b"));
  }

  #[test]
  fn run_devolve_changes_e_last_id() {
    let conn = banco();
    executar_script(&conn, "CREATE TABLE t (id INTEGER PRIMARY KEY, s TEXT)").unwrap();
    executar_um(&conn, "INSERT INTO t (s) VALUES (?)", &[json!("a")]).unwrap();
    let r = executar_um(&conn, "INSERT INTO t (s) VALUES (?)", &[json!("b")]).unwrap();
    assert_eq!(r, Alteracoes { changes: 1, last_id: 2 });

    let r = executar_um(&conn, "UPDATE t SET s = 'x'", &[]).unwrap();
    assert_eq!(r.changes, 2);
  }

  #[test]
  fn alteracoes_serializa_em_camel_case() {
    let json = serde_json::to_value(Alteracoes { changes: 1, last_id: 5 }).unwrap();
    assert_eq!(json, json!({ "changes": 1, "lastId": 5 }));
  }

  #[test]
  fn bool_vira_inteiro() {
    let conn = banco();
    executar_script(&conn, "CREATE TABLE t (b INTEGER)").unwrap();
    executar_um(&conn, "INSERT INTO t VALUES (?)", &[json!(true)]).unwrap();
    assert_eq!(consultar(&conn, "SELECT b FROM t", &[]).unwrap()[0]["b"], json!(1));
  }

  #[test]
  fn script_executa_varios_comandos() {
    let conn = banco();
    executar_script(&conn, "CREATE TABLE a (x); CREATE TABLE b (y);").unwrap();
    assert_eq!(contar(&conn, "a"), 0);
    assert_eq!(contar(&conn, "b"), 0);
  }

  #[test]
  fn lote_desfaz_tudo_se_um_falhar() {
    let mut conn = banco();
    executar_script(&conn, "CREATE TABLE t (s TEXT)").unwrap();
    let comandos = vec![
      Comando { statement: "INSERT INTO t VALUES (?)".into(), values: vec![json!("a")] },
      Comando { statement: "INSERT INTO nao_existe VALUES (?)".into(), values: vec![json!("b")] },
    ];
    assert!(executar_lote(&mut conn, &comandos).is_err());
    assert_eq!(contar(&conn, "t"), 0);
  }

  #[test]
  fn lote_grava_tudo() {
    let mut conn = banco();
    executar_script(&conn, "CREATE TABLE t (i INTEGER)").unwrap();
    let comandos: Vec<Comando> = (0..3000)
      .map(|i| Comando { statement: "INSERT INTO t VALUES (?)".into(), values: vec![json!(i)] })
      .collect();
    executar_lote(&mut conn, &comandos).unwrap();
    assert_eq!(contar(&conn, "t"), 3000);
  }

  #[test]
  fn erro_de_sql_vira_mensagem() {
    let conn = banco();
    let erro = consultar(&conn, "SELEC 1", &[]).unwrap_err();
    assert!(erro.contains("syntax error"), "{erro}");
  }

  #[test]
  fn array_nao_suportado() {
    let conn = banco();
    executar_script(&conn, "CREATE TABLE t (s TEXT)").unwrap();
    let erro = executar_um(&conn, "INSERT INTO t VALUES (?)", &[json!([1, 2])]).unwrap_err();
    assert_eq!(erro, "valor não suportado");
  }

  #[test]
  fn abrir_cria_a_pasta_e_o_arquivo() {
    let pasta = std::env::temp_dir().join(format!("newfocus-teste-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&pasta);
    let caminho = pasta.join("sub").join("newfocus.db");
    let conn = abrir(&caminho).unwrap();
    executar_script(&conn, "CREATE TABLE t (i)").unwrap();
    drop(conn);
    assert!(caminho.exists());
    std::fs::remove_dir_all(&pasta).unwrap();
  }
}
