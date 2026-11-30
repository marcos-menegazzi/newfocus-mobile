import { beforeEach, expect, it, vi } from 'vitest'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))

import { abrirDesktop, executeDesktop, queryDesktop, runBatchDesktop, runDesktop } from './desktop'
import { SCHEMA_SQL } from './schema'
import { VERSAO_COMPILACAO } from '../lib/appInfo'

beforeEach(() => {
  invoke.mockReset().mockResolvedValue(undefined)
})

it('consulta pelo comando db_query trocando undefined por null', async () => {
  invoke.mockResolvedValue([{ a: 1 }])
  await expect(queryDesktop('SELECT ?, ?', [undefined, 1])).resolves.toEqual([{ a: 1 }])
  expect(invoke).toHaveBeenCalledWith('db_query', { sql: 'SELECT ?, ?', values: [null, 1] })
})

it('consulta sem valores manda lista vazia', async () => {
  invoke.mockResolvedValue([])
  await queryDesktop('SELECT 1')
  expect(invoke).toHaveBeenCalledWith('db_query', { sql: 'SELECT 1', values: [] })
})

it('run devolve changes e lastId do Rust', async () => {
  invoke.mockResolvedValue({ changes: 1, lastId: 5 })
  await expect(runDesktop('INSERT INTO t VALUES (?)', [2])).resolves.toEqual({ changes: 1, lastId: 5 })
  expect(invoke).toHaveBeenCalledWith('db_run', { sql: 'INSERT INTO t VALUES (?)', values: [2] })
})

it('execute manda o script inteiro', async () => {
  await executeDesktop('CREATE TABLE a (x); CREATE TABLE b (y);')
  expect(invoke).toHaveBeenCalledWith('db_execute', { sql: 'CREATE TABLE a (x); CREATE TABLE b (y);' })
})

it('lote grande vai em transações de até 2000 comandos', async () => {
  const comandos = Array.from({ length: 4500 }, (_, i) => ({ statement: 'INSERT INTO t VALUES (?)', values: [i, undefined] }))
  await runBatchDesktop(comandos)
  const lotes = invoke.mock.calls.map(([nome, args]) => {
    expect(nome).toBe('db_batch')
    return args.comandos
  })
  expect(lotes.map((l) => l.length)).toEqual([2000, 2000, 500])
  expect(lotes[0][0]).toEqual({ statement: 'INSERT INTO t VALUES (?)', values: [0, null] })
})

it('lote vazio não chama o Rust', async () => {
  await runBatchDesktop([])
  expect(invoke).not.toHaveBeenCalled()
})

it('abrir cria o schema e grava a versão desta compilação', async () => {
  invoke.mockImplementation(async (nome: string) => (nome === 'db_query' ? [] : nome === 'db_run' ? { changes: 0, lastId: 0 } : undefined))
  await abrirDesktop()
  expect(invoke.mock.calls[0]).toEqual(['db_execute', { sql: SCHEMA_SQL }])
  expect(invoke.mock.calls.at(-1)).toEqual(['db_run', { sql: 'UPDATE usuario SET versao = ?', values: [VERSAO_COMPILACAO] }])
})

it('erro do SQLite (texto vindo do Rust) chega como Error com a mesma mensagem', async () => {
  invoke.mockRejectedValue('no such table: nao_existe')
  for (const chamada of [
    () => queryDesktop('SELECT * FROM nao_existe'),
    () => runDesktop('DELETE FROM nao_existe'),
    () => executeDesktop('DELETE FROM nao_existe'),
    () => runBatchDesktop([{ statement: 'DELETE FROM nao_existe', values: [] }]),
  ]) {
    const erro = await chamada().catch((e) => e)
    expect(erro).toBeInstanceOf(Error)
    expect(erro.message).toBe('no such table: nao_existe')
  }
})
