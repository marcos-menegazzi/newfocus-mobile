import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('../platform', () => ({ ehDesktop: () => true }))

const desktop = vi.hoisted(() => ({
  abrirDesktop: vi.fn(),
  queryDesktop: vi.fn(),
  runDesktop: vi.fn(),
  runBatchDesktop: vi.fn(),
  executeDesktop: vi.fn(),
}))
vi.mock('./desktop', () => desktop)

const sqliteConstruido = vi.hoisted(() => vi.fn())
vi.mock('@capacitor-community/sqlite', () => ({
  CapacitorSQLite: {},
  SQLiteConnection: class {
    constructor() {
      sqliteConstruido()
      throw new Error('jeep-sqlite/Capacitor SQLite não deve ser usado no desktop')
    }
  },
}))
vi.mock('./legacy', () => ({
  importLegacyDatabase: vi.fn(() => {
    throw new Error('importação do app Cordova não roda no desktop')
  }),
  legacyDatabasePendente: vi.fn(),
}))

import { execute, query, resetDb, run, runBatch, saveWebDb } from './connection'
import { SCHEMA_SQL } from './schema'

beforeEach(() => {
  desktop.queryDesktop.mockResolvedValue([{ x: 1 }])
  desktop.runDesktop.mockResolvedValue({ changes: 1, lastId: 3 })
  desktop.runBatchDesktop.mockResolvedValue(undefined)
  desktop.executeDesktop.mockResolvedValue(undefined)
  desktop.abrirDesktop.mockResolvedValue(undefined)
})

it('abre o banco do Tauri uma vez só e delega as operações', async () => {
  const [linhas, resultado] = await Promise.all([query('SELECT ?', [1]), run('UPDATE t SET a = ?', [2])])
  expect(desktop.abrirDesktop).toHaveBeenCalledTimes(1)
  expect(linhas).toEqual([{ x: 1 }])
  expect(resultado).toEqual({ changes: 1, lastId: 3 })
  expect(desktop.queryDesktop).toHaveBeenCalledWith('SELECT ?', [1])
  expect(desktop.runDesktop).toHaveBeenCalledWith('UPDATE t SET a = ?', [2])

  const comandos = [{ statement: 'INSERT INTO t VALUES (?)', values: [1] }]
  await runBatch(comandos)
  expect(desktop.runBatchDesktop).toHaveBeenCalledWith(comandos)
  await execute('DELETE FROM t')
  expect(desktop.executeDesktop).toHaveBeenCalledWith('DELETE FROM t')
  expect(desktop.abrirDesktop).toHaveBeenCalledTimes(1)
  expect(sqliteConstruido).not.toHaveBeenCalled()
})

it('saveWebDb não toca no jeep-sqlite', async () => {
  await expect(saveWebDb()).resolves.toBeUndefined()
  expect(sqliteConstruido).not.toHaveBeenCalled()
})

it('resetDb apaga e recria o schema pelo Tauri', async () => {
  await resetDb()
  const scripts = desktop.executeDesktop.mock.calls.map(([sql]) => sql as string)
  expect(scripts.some((s) => s.includes('DROP TABLE IF EXISTS usuario'))).toBe(true)
  expect(scripts.at(-1)).toBe(SCHEMA_SQL)
})
