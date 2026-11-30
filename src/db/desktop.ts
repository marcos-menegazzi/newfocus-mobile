// Banco do app desktop: SQLite servido pelos comandos Rust do Tauri (src-tauri/src/comandos.rs).
import { invoke } from '@tauri-apps/api/core'
import { VERSAO_COMPILACAO } from '../lib/appInfo'
import { LOTE_MAX, semUndefined, type Comando } from './lote'
import { SCHEMA_SQL } from './schema'
import { upgradeSchema } from './upgrade'

/** Os comandos Rust rejeitam com o texto do erro: vira Error, como no plugin do celular. */
async function chamar<T>(comando: string, args: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(comando, args)
  } catch (e) {
    throw e instanceof Error ? e : new Error(String(e))
  }
}

export function queryDesktop<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  return chamar<T[]>('db_query', { sql, values: semUndefined(values) })
}

export function runDesktop(sql: string, values: unknown[] = []): Promise<{ changes: number; lastId?: number }> {
  return chamar('db_run', { sql, values: semUndefined(values) })
}

/** Uma transação por lote de até LOTE_MAX comandos, como no celular. */
export async function runBatchDesktop(comandos: Comando[]): Promise<void> {
  for (let i = 0; i < comandos.length; i += LOTE_MAX) {
    const lote = comandos.slice(i, i + LOTE_MAX).map((c) => ({ statement: c.statement, values: semUndefined(c.values) }))
    await chamar('db_batch', { comandos: lote })
  }
}

export async function executeDesktop(sql: string): Promise<void> {
  await chamar('db_execute', { sql })
}

export async function abrirDesktop(): Promise<void> {
  await executeDesktop(SCHEMA_SQL)
  await upgradeSchema(queryDesktop, executeDesktop)
  // A versão gravada é a enviada na validação da sincronização.
  await runDesktop('UPDATE usuario SET versao = ?', [VERSAO_COMPILACAO])
}
