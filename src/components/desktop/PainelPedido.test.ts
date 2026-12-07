import { createApp, h, nextTick } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import PainelPedido from './PainelPedido.vue'

let app: ReturnType<typeof createApp> | null = null
afterEach(() => app?.unmount())

const ITENS = [
  { idpedido: 1, codproduto: '10', descricao: 'Parafuso', qtd: 2, vlunit: 8.9, vltotal: 17.8 },
  { idpedido: 2, codproduto: '11', descricao: 'Porca', qtd: 10, vlunit: 1.25, vltotal: 12.5 },
]

async function montar(props: Record<string, unknown> = {}) {
  const editar = vi.fn()
  const excluir = vi.fn()
  const host = document.createElement('div')
  app = createApp({
    render: () => h(PainelPedido, {
      itens: ITENS, detalhes: () => [], aberto: true, divergentes: false, ...props, onEditar: editar, onExcluir: excluir,
    }),
  })
  app.mount(host)
  await nextTick()
  return { host, editar, excluir }
}

it('lista os itens do pedido com o título e a contagem', async () => {
  const { host } = await montar()
  const painel = host.querySelector('aside[aria-label="Itens do pedido"]')!
  expect(painel.textContent).toContain('No pedido (2)')
  expect(painel.textContent).toContain('10 - Parafuso')
  expect(painel.textContent).toContain('11 - Porca')
})

it('editar e excluir avisam com o item', async () => {
  const { host, editar, excluir } = await montar()
  host.querySelector<HTMLButtonElement>('button[aria-label="Editar Parafuso"]')!.click()
  expect(editar).toHaveBeenCalledWith(ITENS[0])
  host.querySelector<HTMLButtonElement>('button[aria-label="Excluir Porca"]')!.click()
  expect(excluir).toHaveBeenCalledWith(ITENS[1])
})

it('sem itens mostra o estado vazio', async () => {
  const { host } = await montar({ itens: [] })
  expect(host.textContent).toContain('No pedido (0)')
  expect(host.textContent).toContain('Nenhum item no pedido')
})

it('pedido fechado: editar e excluir ficam bloqueados', async () => {
  const { host } = await montar({ aberto: false })
  expect(host.querySelector<HTMLButtonElement>('button[aria-label="Editar Parafuso"]')!.disabled).toBe(true)
  expect(host.querySelector<HTMLButtonElement>('button[aria-label="Excluir Parafuso"]')!.disabled).toBe(true)
})

it('mostra a legenda só quando algum item difere do pedido', async () => {
  const sem = await montar()
  expect(sem.host.textContent).not.toContain('difere das condições do pedido')
  app!.unmount()
  const com = await montar({ divergentes: true })
  expect(com.host.textContent).toContain('difere das condições do pedido')
})
