mod comandos;
mod db;

use std::sync::Mutex;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder = tauri::Builder::default();

  // Abrir o app de novo foca a janela existente: duas instâncias no mesmo banco não.
  #[cfg(any(target_os = "windows", target_os = "linux"))]
  let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
    if let Some(janela) = app.get_webview_window("main") {
      let _ = janela.unminimize();
      let _ = janela.set_focus();
    }
  }));

  builder
    .plugin(tauri_plugin_http::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_opener::init())
    .invoke_handler(tauri::generate_handler![
      comandos::db_query,
      comandos::db_run,
      comandos::db_execute,
      comandos::db_batch,
    ])
    .setup(|app| {
      // Pasta local (no Windows, %LOCALAPPDATA%): o SQLite em WAL não funciona em perfil
      // móvel redirecionado para a rede, e o Roaming copiaria o banco a cada logoff.
      let caminho = app.path().app_local_data_dir()?.join("newfocus.db");
      let conn = db::abrir(&caminho)?;
      app.manage(db::Banco(Mutex::new(conn)));
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
