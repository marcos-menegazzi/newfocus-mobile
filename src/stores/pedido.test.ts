import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('../db/connection', () => ({ query: vi.fn(), run: vi.fn() }))
vi.mock('../services/pedido/pedido', () => ({ orcamentoToPedido: vi.fn() }))

import { usePedidoStore } from './pedido'
import { orcamentoToPedido } from '../services/pedido/pedido'

describe('transformarOrcamento', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('vira pedido de saída aberto também no cabeçalho em memória', async () => {
    const store = usePedidoStore()
    store.cabecalho = { numpedido: '77', tipo: 'O', status: 'F' }
    store.pedstatus = 'F'

    await store.transformarOrcamento()

    expect(orcamentoToPedido).toHaveBeenCalledWith('77')
    expect(store.cabecalho.tipo).toBe('S')
    expect(store.cabecalho.status).toBe('A')
    expect(store.pedstatus).toBe('A')
  })
})
