// As listas no modo desktop (app Tauri): filtros em barra, grades e tabelas.
import { createPinia, setActivePinia } from 'pinia'
import { createApp, h, type Component } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirBanco, inserir } from '../test/sqlite'
import { useAuthStore } from '../stores/auth'
import ConsultaPedidosView from './ConsultaPedidosView.vue'
import AgendaView from './AgendaView.vue'
import ConsultaClientesView from './ConsultaClientesView.vue'
import ConsultaProdutosView from './ConsultaProdutosView.vue'
import ConsultaTitulosView from './ConsultaTitulosView.vue'
import HistoricoVendasView from './HistoricoVendasView.vue'

const desktop = vi.hoisted(() => ({ useDesktop: vi.fn(() => true) }))
vi.mock('../composables/useDesktop', () => desktop)
const router = vi.hoisted(() => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { idcliente: '1' }, query: { fantasia: 'Alfa' } }),
  useRouter: () => router,
  RouterLink: { props: ['to'], render() { return h('a', { href: '#' }, (this as any).$slots.default?.()) } },
}))
vi.mock('../components/Sidebar.vue', () => ({ default: { render: () => null } }))
vi.mock('../db/connection', () => import('../test/sqlite'))

let app: ReturnType<typeof createApp> | null = null
let host: HTMLElement

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-07T10:00:00'))
  await abrirBanco()
  await inserir('clifor', { clifor: 1, codigo: 1, fantasia: 'Alfa', cidade: 'Joinville' })
  await inserir('clifor', { clifor: 2, codigo: 2, fantasia: 'Beta', cidade: 'Blumenau' })
})

afterEach(() => {
  app?.unmount()
  app = null
  host?.remove()
  document.body.innerHTML = ''
  vi.useRealTimers()
  vi.unstubAllGlobals()
  router.push.mockClear()
  desktop.useDesktop.mockReturnValue(true)
})

async function montar(view: Component, espera: string) {
  host = document.createElement('div')
  document.body.appendChild(host)
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().usuario = { codlic: 1, estoque: 'N' } as any
  app = createApp(view).use(pinia)
  app.mount(host)
  await vi.waitFor(() => expect(host.textContent).toContain(espera))
}

const botao = (raiz: ParentNode, texto: string) =>
  [...raiz.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto) as HTMLButtonElement | undefined

async function pedidos() {
  await inserir('ped', { numpedido: '0000000001', clifor: 1, data: '2026-12-01', total: 100, status: 'A' })
  await inserir('ped', { numpedido: '0000000002', clifor: 2, data: '2026-12-02', total: 250.5, status: 'V' })
  for (const numpedido of ['0000000001', '0000000002']) await inserir('mped', { numpedido, codproduto: 'A', qtd: 1 })
}

describe('barra de filtros', () => {
  it('em Pedidos os filtros ficam na página, sem botão Filtros nem folha, e aplicam na hora', async () => {
    await pedidos()
    await montar(ConsultaPedidosView, '0000000002')
    const barra = host.querySelector('section[aria-label="Filtros"]')
    expect(barra).not.toBeNull()
    expect([...host.querySelectorAll('button')].some((b) => b.getAttribute('aria-label')?.startsWith('Filtros'))).toBe(false)
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    ;[...barra!.querySelectorAll('[role="radio"]')].find((r) => r.textContent?.trim() === 'Aguardando')!.dispatchEvent(new Event('click'))
    await vi.waitFor(() => expect(host.textContent).not.toContain('0000000001'))
    expect(host.textContent).toContain('0000000002')
  })

  it('na Agenda, escolher um cliente na folha de clientes aplica o filtro', async () => {
    await inserir('visitas', { clifor: 1, data_agenda: '2026-12-07', hora: '09:00' })
    await inserir('visitas', { clifor: 2, data_agenda: '2026-12-08' })
    await montar(AgendaView, 'Beta')
    const barra = host.querySelector('section[aria-label="Filtros"]')!
    botao(barra, 'Todos os clientes')!.click()
    await vi.waitFor(() => expect(document.body.querySelector('[role="dialog"]')?.textContent).toContain('Selecionar cliente'))
    const dialogo = document.body.querySelector('[role="dialog"]')!
    ;[...dialogo.querySelectorAll('button')].find((b) => b.textContent?.includes('Alfa'))!.click()
    await vi.waitFor(() => expect(host.textContent).not.toContain('Beta'))
    expect(host.textContent).toContain('Alfa')
  })
})

describe('grades de cartões', () => {
  it('Clientes ficam em grade e o cartão com título em aberto mantém o destaque', async () => {
    await inserir('titulos', { clifor: 1, numero: '1', valor: 10 })
    await montar(ConsultaClientesView, 'Beta')
    const lista = host.querySelector('ul.list')!
    expect(lista.classList).toContain('desk:grade-cartoes')
    expect(lista.querySelector('[data-titulos]')!.className).toContain('bg-sun-100/70')
  })

  it('a regra dos itens da grade não tem especificidade, para as classes do item prevalecerem', async () => {
    // O teste roda no Node, mas o tsconfig do app não tem os tipos dele; o CSS com ?raw chega vazio.
    const fs = await import('node:fs' as string)
    const css: string = fs.readFileSync(`${(globalThis as any).process.cwd()}/src/style.css`, 'utf8')
    const regra = css.match(/@utility grade-cartoes \{[\s\S]*?\n\}/)![0]
    expect(regra).toContain(':where(& > li)')
  })

  it('Produtos ficam em grade', async () => {
    await inserir('produtos', { codigo: 'A', descricao: 'A', descred: 'Produto A' })
    await montar(ConsultaProdutosView, 'Produto A')
    expect(host.querySelector('ul.list')!.classList).toContain('desk:grade-cartoes')
  })

  it('na Agenda cada dia vira uma grade e Incluir visita tem largura natural', async () => {
    await inserir('visitas', { clifor: 1, data_agenda: '2026-12-07', hora: '09:00' })
    await montar(AgendaView, 'Alfa')
    expect(host.querySelector('section ul.list')!.classList).toContain('desk:grade-cartoes')
    expect(botao(host, 'Incluir visita')!.classList).toContain('desk:w-auto')
  })
})

function janela(largura: number) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: largura >= Number(q.match(/(\d+)px/)?.[1] ?? 0),
    addEventListener() {},
    removeEventListener() {},
  }))
}

describe('Pedidos em tabela', () => {
  async function abrir(largura: number) {
    janela(largura)
    await pedidos()
    await inserir('ped', { numpedido: '0000000003', clifor: 1, data: '2026-12-03', total: 80, status: 'S', lancto: 9 })
    await inserir('mped', { numpedido: '0000000003', codproduto: 'A', qtd: 1 })
    await montar(ConsultaPedidosView, '0000000003')
  }

  it('com a janela larga, uma linha por pedido com as ações na própria linha', async () => {
    await abrir(1366)
    const tabela = host.querySelector('table')!
    expect(tabela).not.toBeNull()
    expect(host.querySelector('ul.list')).toBeNull()
    const linhas = tabela.querySelectorAll('tbody tr')
    expect(linhas).toHaveLength(3)
    const enviado = [...linhas].find((l) => l.textContent?.includes('0000000003'))!
    expect(enviado.querySelector('button[aria-label="Boleto do pedido 0000000003"]')).not.toBeNull()
    const aguardando = [...linhas].find((l) => l.textContent?.includes('0000000002'))!
    expect(aguardando.querySelector('button[aria-label="Reenviar pedido 0000000002"]')).not.toBeNull()
    expect(aguardando.querySelector('input[aria-label="Marcar pedido 0000000002 para reenvio"]')).not.toBeNull()
  })

  it('a ação da linha não abre o pedido; clicar no resto da linha abre', async () => {
    await abrir(1366)
    const linha = [...host.querySelectorAll('tbody tr')].find((l) => l.textContent?.includes('0000000002'))!
    ;(linha.querySelector('input[type="checkbox"]') as HTMLInputElement).click()
    expect(router.push).not.toHaveBeenCalled()
    ;(linha.querySelector('td:nth-child(3)') as HTMLElement).click()
    expect(router.push).toHaveBeenCalledWith('/pedidos/0000000002')
  })

  it('com a janela estreita volta a lista de cartões', async () => {
    await abrir(800)
    expect(host.querySelector('table')).toBeNull()
    expect(host.querySelector('ul.list')).not.toBeNull()
  })
})

describe('Títulos e Histórico em tabela', () => {
  const cabecalhos = () => [...host.querySelectorAll('thead th')].map((t) => t.textContent?.trim())

  it('Títulos do cliente: tabela com a janela larga, lista com a estreita', async () => {
    await inserir('titulos', { clifor: 1, numero: '11', valor: 10, vencimento: '2026-12-01', cobranca: 'BOLETO', empresa: 1 })
    await inserir('titulos', { clifor: 1, numero: '12', valor: 20, vencimento: '2026-12-20', cobranca: 'BOLETO', empresa: 1 })
    janela(1366)
    await montar(ConsultaTitulosView, '20,00')
    expect(cabecalhos()).toEqual(['Nº', 'Cobrança', 'Empresa', 'Vencimento', 'Valor'])
    expect(host.querySelectorAll('tbody tr')).toHaveLength(2)
    expect(host.querySelector('tbody tr td.text-danger-700')?.textContent).toContain('01/12/2026')
    app!.unmount()
    host.remove()
    janela(800)
    await montar(ConsultaTitulosView, 'Nº 12')
    expect(host.querySelector('table')).toBeNull()
  })

  it('Histórico de vendas: tabela e a linha abre a venda', async () => {
    await inserir('histvenda', { clifor: 1, lancto: 1, pedido: 501, data: '2026-12-02', total: 300, quantidade: 3 })
    await inserir('histitens', { lancto: 1, pedido: 501, produto: 'A', faturamento: 'S', quant: 3, vltotal: 300 })
    janela(1366)
    await montar(HistoricoVendasView, 'Alfa')
    expect(cabecalhos()).toEqual(['Nº', 'Data', 'Cliente', 'Itens', 'Total'])
    ;(host.querySelector('tbody tr td:nth-child(3)') as HTMLElement).click()
    expect(router.push).toHaveBeenCalled()
  })
})
