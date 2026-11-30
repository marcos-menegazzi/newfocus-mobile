import { expect, it, vi } from 'vitest'

vi.mock('../../platform', () => ({ ehDesktop: () => true }))
const arquivos = vi.hoisted(() => ({ abrirPdfLocal: vi.fn(), nomePdfUnico: vi.fn(() => 'pedido123-20261130090507.pdf') }))
vi.mock('../../platform/arquivos', () => arquivos)
const query = vi.hoisted(() => vi.fn())
vi.mock('../../db/connection', () => ({ query }))

import { imprimirPedido } from './imprimir'

it('no desktop imprime em A4 e abre o PDF gravado com nome único', async () => {
  query
    .mockResolvedValueOnce([{ fantasia: 'VOLTPLUS', data: '2026-11-30', cliente: 'CLIENTE', total: 100, obsped: '' }])
    .mockResolvedValueOnce([{ codigo: 'P1', produto: 'BATERIA', qtd: 1, vlunit: 100, vltotal: 100, peso: 10 }])
  const open = vi.spyOn(window, 'open').mockReturnValue(null)

  await imprimirPedido(123)

  expect(arquivos.nomePdfUnico).toHaveBeenCalledWith('pedido123')
  const [nome, bytes] = arquivos.abrirPdfLocal.mock.calls[0]
  expect(nome).toBe('pedido123-20261130090507.pdf')
  const pdf = new TextDecoder('latin1').decode(bytes as Uint8Array)
  expect(pdf.startsWith('%PDF')).toBe(true)
  // A4 em pontos: 595.28 x 841.89.
  expect(pdf).toMatch(/MediaBox \[0 0 595\.2\d+ 841\.8\d+\]/)
  expect(open).not.toHaveBeenCalled()
})
