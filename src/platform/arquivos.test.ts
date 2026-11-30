import { beforeEach, expect, it, vi } from 'vitest'

const fs = vi.hoisted(() => ({
  BaseDirectory: { AppCache: 16 },
  mkdir: vi.fn(),
  writeFile: vi.fn(),
  exists: vi.fn(),
  remove: vi.fn(),
}))
vi.mock('@tauri-apps/plugin-fs', () => fs)
const opener = vi.hoisted(() => ({ openPath: vi.fn(), openUrl: vi.fn() }))
vi.mock('@tauri-apps/plugin-opener', () => opener)
vi.mock('@tauri-apps/api/path', () => ({
  appCacheDir: async () => '/cache/app',
  join: async (...partes: string[]) => partes.join('/'),
}))

import { abrirPdfLocal, abrirUrlExterna, apagarPdfsLocais, nomePdfUnico } from './arquivos'

const ordem: string[] = []
beforeEach(() => {
  ordem.length = 0
  for (const f of [fs.mkdir, fs.writeFile, fs.exists, fs.remove, opener.openPath, opener.openUrl]) f.mockReset()
  fs.mkdir.mockImplementation(async () => void ordem.push('mkdir'))
  fs.writeFile.mockImplementation(async () => void ordem.push('write'))
  opener.openPath.mockImplementation(async () => void ordem.push('open'))
})

it('nome do PDF leva data e hora local', () => {
  expect(nomePdfUnico('pedido123', new Date(2026, 10, 30, 9, 5, 7))).toBe('pedido123-20261130090507.pdf')
})

it('reimprimir um segundo depois gera outro arquivo (o leitor do Windows trava o anterior)', () => {
  const a = nomePdfUnico('pedido123', new Date(2026, 10, 30, 9, 5, 7))
  const b = nomePdfUnico('pedido123', new Date(2026, 10, 30, 9, 5, 8))
  expect(a).not.toBe(b)
})

it('grava o PDF no cache do app e abre no leitor padrão', async () => {
  const bytes = new Uint8Array([37, 80, 68, 70])
  await abrirPdfLocal('a.pdf', bytes)
  expect(fs.mkdir).toHaveBeenCalledWith('pdf', { baseDir: fs.BaseDirectory.AppCache, recursive: true })
  expect(fs.writeFile).toHaveBeenCalledWith('pdf/a.pdf', bytes, { baseDir: fs.BaseDirectory.AppCache })
  expect(opener.openPath).toHaveBeenCalledWith('/cache/app/pdf/a.pdf')
  expect(ordem).toEqual(['mkdir', 'write', 'open'])
})

it('URL externa abre no navegador padrão', async () => {
  await abrirUrlExterna('https://srv/x/danfe.pdf')
  expect(opener.openUrl).toHaveBeenCalledWith('https://srv/x/danfe.pdf')
})

it('apaga a pasta de PDFs quando existe', async () => {
  fs.exists.mockResolvedValue(true)
  await apagarPdfsLocais()
  expect(fs.exists).toHaveBeenCalledWith('pdf', { baseDir: fs.BaseDirectory.AppCache })
  expect(fs.remove).toHaveBeenCalledWith('pdf', { baseDir: fs.BaseDirectory.AppCache, recursive: true })
})

it('sem pasta de PDFs não tenta apagar', async () => {
  fs.exists.mockResolvedValue(false)
  await apagarPdfsLocais()
  expect(fs.remove).not.toHaveBeenCalled()
})
