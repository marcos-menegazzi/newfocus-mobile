import { createApp, h, nextTick } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import AcoesPedido, { type AcaoPedido } from './AcoesPedido.vue'

let app: ReturnType<typeof createApp> | null = null
afterEach(() => app?.unmount())

const finalizar = vi.fn()
const boleto = vi.fn()
const cancelar = vi.fn()
const ACOES: AcaoPedido[] = [
  { label: 'Finalizar pedido', icon: 'check', fn: finalizar, motivo: null },
  { label: 'Gerar boleto', icon: 'barcode', fn: boleto, motivo: 'Pedido fechado' },
  { label: 'Cancelar pedido', icon: 'ban', fn: cancelar, motivo: null, danger: true },
]

async function montar(props: { acoes?: AcaoPedido[]; ocupado?: boolean } = {}) {
  const executar = vi.fn()
  const host = document.createElement('div')
  app = createApp({ render: () => h(AcoesPedido, { acoes: ACOES, ocupado: false, ...props, onExecutar: executar }) })
  app.mount(host)
  await nextTick()
  const botao = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!
  return { host, executar, botao }
}

it('mostra um botão por ação, numa barra de ferramentas', async () => {
  const { host } = await montar()
  const barra = host.querySelector('[role="toolbar"][aria-label="Ações do pedido"]')!
  expect(barra.querySelectorAll('button')).toHaveLength(3)
})

it('ação que não se aplica fica desabilitada, com o motivo', async () => {
  const { botao } = await montar()
  expect(botao('Gerar boleto').disabled).toBe(true)
  expect(botao('Gerar boleto').title).toBe('Pedido fechado')
  expect(botao('Finalizar pedido').disabled).toBe(false)
})

it('ações de exclusão ficam separadas, à direita', async () => {
  const { botao } = await montar()
  expect(botao('Cancelar pedido').closest('.ml-auto')).not.toBeNull()
  expect(botao('Finalizar pedido').closest('.ml-auto')).toBeNull()
})

it('clicar executa a função da ação', async () => {
  const { botao, executar } = await montar()
  botao('Finalizar pedido').click()
  expect(executar).toHaveBeenCalledWith(finalizar)
})

it('com uma ação em andamento, todas ficam desabilitadas', async () => {
  const { botao, executar } = await montar({ ocupado: true })
  expect(botao('Finalizar pedido').disabled).toBe(true)
  expect(botao('Cancelar pedido').disabled).toBe(true)
  botao('Finalizar pedido').click()
  expect(executar).not.toHaveBeenCalled()
})
