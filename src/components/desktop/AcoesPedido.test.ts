import { createApp, h, nextTick } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import AcoesPedido, { type AcaoPedido } from './AcoesPedido.vue'

let app: ReturnType<typeof createApp> | null = null
afterEach(() => {
  app?.unmount()
  vi.unstubAllGlobals()
})

const finalizar = vi.fn()
const novo = vi.fn()
const boleto = vi.fn()
const cancelar = vi.fn()
const ACOES: AcaoPedido[] = [
  { label: 'Finalizar pedido', icon: 'check', fn: finalizar, motivo: null },
  { label: 'Novo pedido', icon: 'plus', fn: novo, motivo: null },
  { label: 'Gerar boleto', icon: 'barcode', fn: boleto, motivo: 'Pedido fechado' },
  { label: 'Cancelar pedido', icon: 'ban', fn: cancelar, motivo: null, danger: true },
]

async function montar(props: { acoes?: AcaoPedido[]; ocupado?: boolean } = {}) {
  const executar = vi.fn()
  const host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp({ render: () => h(AcoesPedido, { acoes: ACOES, ocupado: false, ...props, onExecutar: executar }) })
  app.mount(host)
  await nextTick()
  const barra = host.querySelector<HTMLElement>('[role="toolbar"][aria-label="Ações do pedido"]')!
  const naBarra = () => [...barra.querySelectorAll<HTMLButtonElement>('button:not([role="menuitem"]):not([aria-haspopup])')]
  const gatilho = () => barra.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!
  const itemMenu = (label: string) =>
    [...host.querySelectorAll<HTMLButtonElement>('[role="menu"] [role="menuitem"]')].find((b) => b.textContent?.includes(label))
  const abrirMenu = async () => {
    gatilho().click()
    await nextTick()
    await nextTick()
  }
  return { host, barra, executar, naBarra, gatilho, itemMenu, abrirMenu }
}

it('na barra ficam só as ações que se aplicam agora', async () => {
  const { naBarra } = await montar()
  expect(naBarra().map((b) => b.textContent?.trim())).toEqual(['Finalizar pedido', 'Novo pedido'])
})

it('a ação que não se aplica fica no menu Mais ações, desabilitada e com o motivo', async () => {
  const { itemMenu, abrirMenu, gatilho } = await montar()
  expect(gatilho().getAttribute('aria-expanded')).toBe('false')
  await abrirMenu()
  expect(gatilho().getAttribute('aria-expanded')).toBe('true')
  const boletoItem = itemMenu('Gerar boleto')!
  expect(boletoItem.disabled).toBe(true)
  expect(boletoItem.textContent).toContain('Pedido fechado')
})

it('as ações de exclusão ficam no fim do menu, separadas', async () => {
  const { itemMenu, abrirMenu, naBarra, executar } = await montar()
  expect(naBarra().some((b) => b.textContent?.includes('Cancelar'))).toBe(false)
  await abrirMenu()
  const cancelarItem = itemMenu('Cancelar pedido')!
  expect(cancelarItem.previousElementSibling?.getAttribute('role')).toBe('separator')
  cancelarItem.click()
  expect(executar).toHaveBeenCalledWith(cancelar)
})

it('clicar executa a função da ação', async () => {
  const { naBarra, executar } = await montar()
  naBarra()[0].click()
  expect(executar).toHaveBeenCalledWith(finalizar)
})

it('com uma ação em andamento, todas ficam desabilitadas', async () => {
  const { naBarra, executar, abrirMenu, itemMenu } = await montar({ ocupado: true })
  expect(naBarra().every((b) => b.disabled)).toBe(true)
  naBarra()[0].click()
  expect(executar).not.toHaveBeenCalled()
  await abrirMenu()
  expect(itemMenu('Cancelar pedido')!.disabled).toBe(true)
})

it('Esc fecha o menu e devolve o foco ao botão Mais ações', async () => {
  const { host, abrirMenu, gatilho } = await montar()
  await abrirMenu()
  const menu = host.querySelector<HTMLElement>('[role="menu"]')!
  expect(document.activeElement?.textContent).toContain('Cancelar pedido')
  menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await nextTick()
  expect(host.querySelector('[role="menu"]')).toBeNull()
  expect(document.activeElement).toBe(gatilho())
})

it('o que não cabe na barra vai para o menu', async () => {
  // Barra de 300 px, cada ação com 140 px e o Mais ações com 120 px: cabe uma ação.
  let avisar: () => void = () => {}
  vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { avisar = cb } observe() {} disconnect() {} })
  const largura = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute('data-mais') ? 120 : 140
  })
  const area = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300)
  try {
    const { naBarra, abrirMenu, itemMenu } = await montar()
    avisar()
    await nextTick()
    expect(naBarra().map((b) => b.textContent?.trim())).toEqual(['Finalizar pedido'])
    await abrirMenu()
    expect(itemMenu('Novo pedido')!.disabled).toBe(false)
  } finally {
    largura.mockRestore()
    area.mockRestore()
  }
})
