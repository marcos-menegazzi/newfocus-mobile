import { expect, it, vi } from 'vitest'

vi.mock('../../db/connection', () => ({ query: vi.fn() }))

import { totaisImpressao } from './imprimir'

it('soma bruto, desconto, peso e quantidade a partir dos itens', () => {
  const itens = [
    { codigo: 'A', produto: 'Bateria', qtd: 2, vlunit: 10, vltotal: 20, peso: 1.5 },
    { codigo: 'B', produto: 'Cabo', qtd: 1, vlunit: 5, vltotal: 5, peso: null as unknown as number },
  ]
  expect(totaisImpressao({ data: '2026-11-30', total: 22 }, itens)).toEqual({
    bruto: 25, desconto: 3, total: 22, peso: 3, quantidade: 3,
  })
})

it('pedido sem itens tem totais zerados', () => {
  expect(totaisImpressao({ data: '2026-11-30', total: 0 }, [])).toEqual({
    bruto: 0, desconto: 0, total: 0, peso: 0, quantidade: 0,
  })
})
