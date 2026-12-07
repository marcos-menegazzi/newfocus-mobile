import { App, type BackButtonListener } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { query, run } from '../db/connection'
import NovoPedidoView from './NovoPedidoView.vue'

const router = vi.hoisted(() => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }))
const rota = vi.hoisted(() => ({ name: 'pedido-edit', params: { numpedido: '0000000001' } as Record<string, string> }))
vi.mock('vue-router', () => ({
  useRoute: () => rota,
  useRouter: () => router,
}))
const desktop = vi.hoisted(() => ({ useDesktop: vi.fn(() => false) }))
vi.mock('../composables/useDesktop', () => desktop)
vi.mock('../components/Sidebar.vue', () => ({ default: { render: () => null } }))
vi.mock('../db/connection', () => ({ query: vi.fn(), run: vi.fn(), saveWebDb: vi.fn() }))
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn() } }))

it('volta pelas etapas com o botão do Android e sai diretamente pela seta do topo', async () => {
  const remove = vi.fn().mockResolvedValue(undefined)
  let voltarAndroid!: BackButtonListener
  vi.mocked(App.addListener).mockImplementation(async (evento, listener) => {
    expect(evento).toBe('backButton')
    voltarAndroid = listener as BackButtonListener
    return { remove }
  })
  vi.mocked(query).mockImplementation(async (sql) => sql.startsWith('SELECT p.*, c.inativo')
    ? [{ numpedido: '0000000001', etapa: 3, status: 'A', tabela: 1 }]
    : [])
  vi.mocked(run).mockResolvedValue({ changes: 1 })
  const plataforma = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')
  const rolar = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const historico = vi.spyOn(window.history, 'length', 'get').mockReturnValue(2)
  const host = document.createElement('div')
  const app = createApp(NovoPedidoView).use(createPinia())
  app.mount(host)

  const etapaAtual = () => host.querySelector('[aria-current="step"]')?.textContent
  try {
    await vi.waitFor(() => expect(etapaAtual()).toContain('Revisão'))

    host.querySelector<HTMLButtonElement>('header button[aria-label="Voltar"]')!.click()
    expect(router.back).toHaveBeenCalledOnce()
    expect(etapaAtual()).toContain('Revisão')
    router.back.mockClear()

    for (const [indice, etapa] of [[2, 'Pagamento'], [1, 'Produtos'], [0, 'Cliente']] as const) {
      await voltarAndroid({ canGoBack: true })
      expect(etapaAtual()).toContain(etapa)
      expect(run).toHaveBeenCalledWith('UPDATE ped SET etapa = ? WHERE numpedido = ?', [indice, '0000000001'])
      expect(router.back).not.toHaveBeenCalled()
    }

    await voltarAndroid({ canGoBack: true })
    expect(router.back).toHaveBeenCalledOnce()
  } finally {
    app.unmount()
    plataforma.mockRestore()
    rolar.mockRestore()
    historico.mockRestore()
  }
  await vi.waitFor(() => expect(remove).toHaveBeenCalledOnce())
})

it.each(['F', 'V', 'S', 'Z', 'C'])('pedido %s: o botão do Android volta à tela anterior, em qualquer etapa', async (status) => {
  router.back.mockClear()
  let voltarAndroid!: BackButtonListener
  vi.mocked(App.addListener).mockImplementation(async (_, listener) => {
    voltarAndroid = listener as BackButtonListener
    return { remove: vi.fn().mockResolvedValue(undefined) }
  })
  vi.mocked(query).mockImplementation(async (sql) => sql.startsWith('SELECT p.*, c.inativo')
    ? [{ numpedido: '0000000001', etapa: 1, status, tabela: 1 }]
    : [])
  const plataforma = vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')
  const rolar = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const host = document.createElement('div')
  const app = createApp(NovoPedidoView).use(createPinia())
  app.mount(host)

  const etapaAtual = () => host.querySelector('[aria-current="step"]')?.textContent
  try {
    await vi.waitFor(() => expect(etapaAtual()).toContain('Revisão'))
    await voltarAndroid({ canGoBack: true })
    expect(router.back).toHaveBeenCalledOnce()
    expect(etapaAtual()).toContain('Revisão')

    const produtos = [...host.querySelectorAll<HTMLButtonElement>('nav button')].find((b) => b.textContent?.includes('Produtos'))!
    produtos.click()
    await vi.waitFor(() => expect(etapaAtual()).toContain('Produtos'))
    await voltarAndroid({ canGoBack: true })
    expect(router.back).toHaveBeenCalledTimes(2)
    expect(etapaAtual()).toContain('Produtos')
  } finally {
    app.unmount()
    plataforma.mockRestore()
    rolar.mockRestore()
  }
})

describe('desktop', () => {
  async function abrir({ numpedido = '0000000001', etapa = 3 }: { numpedido?: string; etapa?: number } = {}) {
    rota.name = numpedido ? 'pedido-edit' : 'pedido-novo'
    rota.params = numpedido ? { numpedido } : {}
    vi.mocked(App.addListener).mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) } as any)
    vi.mocked(query).mockImplementation(async (sql) => sql.startsWith('SELECT p.*, c.inativo')
      ? [{ numpedido: '0000000001', etapa, status: 'A', tabela: 1 }]
      : [])
    vi.mocked(run).mockResolvedValue({ changes: 1 })
    const host = document.createElement('div')
    const app = createApp(NovoPedidoView).use(createPinia())
    app.mount(host)
    await vi.waitFor(() => expect(host.querySelector('[aria-current="step"]')).not.toBeNull())
    return { host, app }
  }

  afterEach(() => {
    desktop.useDesktop.mockReturnValue(false)
    rota.name = 'pedido-edit'
    rota.params = { numpedido: '0000000001' }
  })

  it('no desktop as ações do pedido ficam numa barra, sem o botão Mais ações', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host, app } = await abrir()
    await vi.waitFor(() => expect(host.querySelector('[role="toolbar"][aria-label="Ações do pedido"]')).not.toBeNull())
    expect(host.querySelector('button[aria-label="Mais ações"]')).toBeNull()
    app.unmount()
  })

  it('no desktop o pedido ainda sem número não mostra a barra de ações', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host, app } = await abrir({ numpedido: '' })
    expect(host.querySelector('[role="toolbar"]')).toBeNull()
    app.unmount()
  })

  function janela(larga: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches: larga, addEventListener() {}, removeEventListener() {} }))
  }

  it('no desktop largo os itens ficam num painel ao lado da busca, sem as abas', async () => {
    desktop.useDesktop.mockReturnValue(true)
    janela(true)
    const { host, app } = await abrir({ etapa: 1 })
    await vi.waitFor(() => expect(host.querySelector('aside[aria-label="Itens do pedido"]')).not.toBeNull())
    expect(host.querySelector('[role="radiogroup"][aria-label="Produtos"]')).toBeNull()
    expect(host.querySelector('input[type="search"]')).not.toBeNull()
    app.unmount()
    vi.unstubAllGlobals()
  })

  it('no desktop com a janela estreita voltam as abas, sem o painel', async () => {
    desktop.useDesktop.mockReturnValue(true)
    janela(false)
    const { host, app } = await abrir({ etapa: 1 })
    await vi.waitFor(() => expect(host.querySelector('[role="radiogroup"][aria-label="Produtos"]')).not.toBeNull())
    expect(host.querySelector('aside[aria-label="Itens do pedido"]')).toBeNull()
    app.unmount()
    vi.unstubAllGlobals()
  })

  function secao(host: HTMLElement, titulo: string): HTMLElement {
    const h2 = [...host.querySelectorAll('section h2')].find((h) => h.textContent?.trim() === titulo)
    const s = h2?.closest('section')
    if (!s) throw new Error(`seção ${titulo} não encontrada`)
    return s as HTMLElement
  }

  it('no desktop a Revisão fica em duas colunas: Cliente e Produtos à esquerda (a mais larga), Pagamento e Observações à direita', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host, app } = await abrir({ etapa: 3 })
    await vi.waitFor(() => secao(host, 'Observações'))
    const [cli, prod, pag, obs] = ['Cliente', 'Produtos', 'Pagamento', 'Observações'].map((t) => secao(host, t))
    expect(cli.parentElement).toBe(prod.parentElement)
    expect(pag.parentElement).toBe(obs.parentElement)
    expect(cli.parentElement).not.toBe(pag.parentElement)
    expect(cli.parentElement!.parentElement).toBe(pag.parentElement!.parentElement)
    expect(cli.parentElement!.parentElement!.classList).toContain('lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')
    app.unmount()
  })

  it('no desktop a etapa Cliente põe o cliente numa faixa e, abaixo, o pedido e as condições lado a lado', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host, app } = await abrir({ etapa: 0 })
    await vi.waitFor(() => expect(host.querySelector('fieldset')).not.toBeNull())
    const fieldset = host.querySelector('fieldset')!
    const cliente = fieldset.previousElementSibling
    expect(cliente?.tagName).toBe('SECTION')
    expect(cliente!.classList).toContain('desk:lg:grid')
    expect(fieldset.classList).toContain('desk:lg:grid-cols-2')
    expect(fieldset.querySelectorAll(':scope > section')).toHaveLength(2)
    app.unmount()
  })

  it('no desktop as condições comerciais ficam em pares quando o painel tem largura', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host, app } = await abrir({ etapa: 0 })
    await vi.waitFor(() => expect(host.querySelector('fieldset')).not.toBeNull())
    const pares = host.querySelectorAll('fieldset section .\\@lg\\:grid-cols-2')
    expect([...pares].map((p) => [...p.querySelectorAll('.label')].map((l) => l.textContent?.trim()))).toEqual([
      ['Condição de pagamento', 'Tabela de preço'],
      ['Carga', 'Comissão'],
    ])
    app.unmount()
  })

  it('no desktop o Pagamento distribui as seções em duas colunas', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host, app } = await abrir({ etapa: 2 })
    await vi.waitFor(() => secao(host, 'Parcelas'))
    expect(secao(host, 'Parcelas').closest('fieldset')!.classList).toContain('desk:lg:grid-cols-2')
    app.unmount()
  })

  it('no celular continua o botão Mais ações, sem a barra', async () => {
    const { host, app } = await abrir()
    await vi.waitFor(() => expect(host.querySelector('button[aria-label="Mais ações"]')).not.toBeNull())
    expect(host.querySelector('[role="toolbar"]')).toBeNull()
    app.unmount()
  })
})
