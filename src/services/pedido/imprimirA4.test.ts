import { describe, expect, it, vi } from 'vitest'

vi.mock('../../db/connection', () => ({ query: vi.fn() }))

import { gerarPdfPedidoA4 } from './imprimirA4'
import type { CabecalhoImpressao, ItemImpressao } from './imprimir'

const cab = (extra: Partial<CabecalhoImpressao> = {}): CabecalhoImpressao => ({
  fantasia: 'VOLTPLUS BATERIAS',
  data: '2026-11-30',
  cliente: 'AUTO PECAS CENTRAL',
  codcliente: 42,
  endereco: 'Rua XV',
  numero: '100',
  bairro: 'Centro',
  cidade: 'JOACABA',
  estado: 'SC',
  tabela: 1,
  tabela_nome: 'VAREJO',
  condicao: '30 DIAS',
  operacao: 'VENDA',
  total: 950,
  retsuc: 0,
  obsped: '',
  ...extra,
})

const itens = (n: number): ItemImpressao[] =>
  Array.from({ length: n }, (_, i) => ({
    codigo: `P${i + 1}`,
    produto: `BATERIA MODELO ${i + 1}`,
    qtd: 1,
    vlunit: 100,
    vltotal: 100,
    peso: 10,
  }))

const texto = (doc: ReturnType<typeof gerarPdfPedidoA4>) => doc.output()
const ocorrencias = (s: string, trecho: string) => s.split(trecho).length - 1

describe('pedido em A4', () => {
  it('pedido curto cabe numa página com cabeçalho, itens e assinatura', () => {
    const doc = gerarPdfPedidoA4(123, cab(), itens(3))
    expect(doc.getNumberOfPages()).toBe(1)
    const s = texto(doc)
    expect(s).toContain('PEDIDO 123 - Data: 30/11/2026')
    expect(s).toContain('42 - AUTO PECAS CENTRAL - JOACABA SC')
    expect(s).toContain('Rua XV, 100, Centro')
    expect(s).toContain('Valor Unit.')
    expect(s).toContain('P1 - BATERIA MODELO 1')
    expect(s).toContain('Assinatura')
    expect(doc.internal.pageSize.getWidth()).toBeCloseTo(210, 0)
  })

  it('sem retorno de sucata não imprime a linha', () => {
    expect(texto(gerarPdfPedidoA4(1, cab({ retsuc: 0 }), itens(1)))).not.toContain('Ret. Sucata')
    expect(texto(gerarPdfPedidoA4(1, cab({ retsuc: 12 }), itens(1)))).toContain('Ret. Sucata: 12 kg')
  })

  it('sem observação não imprime Obs.', () => {
    expect(texto(gerarPdfPedidoA4(1, cab({ obsped: '' }), itens(1)))).not.toContain('Obs.:')
    expect(texto(gerarPdfPedidoA4(1, cab({ obsped: 'ENTREGAR DE MANHA' }), itens(1)))).toContain('Obs.: ENTREGAR DE MANHA')
  })

  it('pedido longo quebra página e repete o cabeçalho da tabela', () => {
    const doc = gerarPdfPedidoA4(77, cab(), itens(80))
    const paginas = doc.getNumberOfPages()
    expect(paginas).toBeGreaterThanOrEqual(2)
    const s = texto(doc)
    expect(ocorrencias(s, 'Valor Unit.')).toBeGreaterThanOrEqual(paginas)
    expect(s).toContain(`Pedido 77 - página 2/${paginas}`)
    expect(s).toContain('P80 - BATERIA MODELO 80')
  })

  it('observação longa ocupa páginas a mais em vez de transbordar', () => {
    const semObs = gerarPdfPedidoA4(5, cab(), itens(40)).getNumberOfPages()
    const comObs = gerarPdfPedidoA4(5, cab({ obsped: 'OBSERVACAO '.repeat(300) }), itens(40)).getNumberOfPages()
    expect(comObs).toBeGreaterThan(semObs)
  })
})
