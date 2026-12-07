// As demais telas no modo desktop (app Tauri): largura de leitura, colunas e grade.
import { createPinia, setActivePinia } from 'pinia'
import { createApp, h, type Component } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirBanco, inserir } from '../test/sqlite'
import { useAuthStore } from '../stores/auth'
import ProdutoView from './ProdutoView.vue'
import TituloView from './TituloView.vue'
import VendaView from './VendaView.vue'
import SyncView from './SyncView.vue'
import ConfigView from './ConfigView.vue'
import OsView from './OsView.vue'
import DiarioView from './DiarioView.vue'
import DespesasView from './DespesasView.vue'
import CadastroClienteView from './CadastroClienteView.vue'
import HomeView from './HomeView.vue'
import MetasView from './MetasView.vue'

const desktop = vi.hoisted(() => ({ useDesktop: vi.fn(() => true) }))
vi.mock('../composables/useDesktop', () => desktop)
vi.mock('vue-router', () => ({
  useRoute: () => ({
    params: { codigo: 'P1', idtitulo: '1', pedido: '77' },
    query: { cliente: 'Alfa', data: '2026-12-01', total: '150' },
  }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  onBeforeRouteLeave: vi.fn(),
  RouterLink: { props: ['to'], render() { return h('a', { href: '#' }, (this as any).$slots.default?.()) } },
}))
vi.mock('../components/Sidebar.vue', () => ({ default: { render: () => null } }))
vi.mock('../db/connection', () => import('../test/sqlite'))
vi.mock('../services/sync/context', () => ({ call: vi.fn().mockResolvedValue('') }))
vi.mock('../services/metas', async (orig) => ({
  ...(await orig<object>()),
  linhasMetas: () => ({
    tipo: 'G',
    rows: [
      { label: 'FERRAGENS', quantidade: '10', total: '1500', meta: '2000', falta: '500', percmeta: '75', percfalta: '25' },
      { label: 'TINTAS', quantidade: '4', total: '900', meta: '800', falta: '0', percmeta: '112', percfalta: '0' },
    ],
  }),
}))
vi.mock('../services/os', async (orig) => ({
  ...(await orig<object>()),
  listarHistorico: vi.fn().mockResolvedValue([
    { os: 'OS 10', codigo: '1', tipo: 'D', funcionario: 'JOAO', data: '07/12/2026', valor: '45,00', registro: '100' },
  ]),
  listarOs: vi.fn().mockResolvedValue([{ codigo: '10', descricao: 'OS 10 - Obra Centro' }]),
  listarContas: vi.fn().mockResolvedValue([{ codigo: '3', descricao: 'Combustível' }]),
}))

let app: ReturnType<typeof createApp> | null = null
let host: HTMLElement

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-07T10:00:00'))
  await abrirBanco()
  await inserir('clifor', { clifor: 1, codigo: 1, fantasia: 'Alfa', razao: 'ALFA LTDA', cidade: 'Joinville', estado: 'SC' })
  await inserir('produtos', { codigo: 'P1', descricao: 'BATERIA 60AH', descred: 'Bateria 60Ah', observacao: 'Garantia de 1 ano' })
  await inserir('estoque', { codigo: 'P1', empresa: 1, estoque: 8 })
  await inserir('tpreco', { codigo: 1, descricao: 'Tabela A' })
  await inserir('mvtpreco', { tabela_codigo: 1, produto: 'P1', venda: 100, minimo: 90, maximo: 120 })
  await inserir('titulos', { idtitulo: 1, clifor: 1, numero: '500/1', empresa: 1, valor: 75, vencimento: '2026-12-01', obs: 'Parcela um' })
  await inserir('histvenda', { pedido: 77, lancto: 1 })
  await inserir('histitens', { pedido: 77, lancto: 1, sequencia: 1, produto: 'P1', descricao: 'Bateria 60Ah', quant: 1, vlunit: 150, vltotal: 150, faturamento: 'S' })
})

afterEach(() => {
  app?.unmount()
  app = null
  host?.remove()
  document.body.innerHTML = ''
  vi.useRealTimers()
  desktop.useDesktop.mockReturnValue(true)
})

async function montar(view: Component, espera: string) {
  host = document.createElement('div')
  document.body.appendChild(host)
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().usuario = { codlic: 1, usuario: 'VENDEDOR', estoque: 'N' } as any
  app = createApp(view).use(pinia)
  app.mount(host)
  await vi.waitFor(() => expect(host.textContent).toContain(espera))
}

describe('largura de leitura', () => {
  it('o utilitário leitura limita a ~960 px e centraliza', async () => {
    const fs: any = await import('node:fs' as string)
    const css: string = fs.readFileSync(`${(globalThis as any).process.cwd()}/src/style.css`, 'utf8')
    const bloco = css.match(/@utility leitura \{([^}]*)\}/)?.[1] ?? ''
    expect(bloco).toMatch(/max-width:\s*60rem/)
    expect(bloco).toMatch(/margin-inline:\s*auto/)
  })

  it.each([
    ['Produto', ProdutoView, 'Tabela A'],
    ['Título', TituloView, 'Parcela um'],
    ['Venda', VendaView, '1 item'],
    ['Sincronizar', SyncView, 'Aguardando envio'],
    ['Configuração', ConfigView, 'Servidor'],
    ['Visão geral (OS)', OsView, 'OS 10'],
    ['Diário de obra', DiarioView, 'Horários'],
    ['Lançar despesa', DespesasView, 'Foto da nota fiscal'],
  ] as const)('%s usa a largura de leitura', async (_nome, view, espera) => {
    await montar(view, espera)
    expect(host.querySelector('.page')!.classList).toContain('desk:leitura')
  })
})

/** A seção (ou o elemento) cujo título tem o texto. */
function secao(texto: string): Element {
  const titulo = [...host.querySelectorAll('h2')].find((t) => t.textContent?.includes(texto))
  expect(titulo, `título "${texto}"`).toBeTruthy()
  return titulo!.closest('section') ?? titulo!
}

/** `a` e `b` ficam em colunas diferentes de um mesmo grid de duas colunas (a partir de xl). */
function emColunas(a: Element, b: Element) {
  const grid = a.closest('.xl\\:grid')
  expect(grid, 'grid de colunas').not.toBeNull()
  expect(grid!.classList).toContain('xl:grid-cols-2')
  expect(b.closest('.xl\\:grid')).toBe(grid)
  const coluna = (el: Element) => [...grid!.children].find((c) => c.contains(el))
  expect(coluna(a)).not.toBe(coluna(b))
}

describe('duas colunas a partir de xl', () => {
  it('Produto: dados e estoque | preços e observação', async () => {
    await montar(ProdutoView, 'Tabela A')
    emColunas(host.querySelector('section.panel')!, secao('Preços'))
    emColunas(secao('Estoque'), secao('Observação'))
  })

  it('Sincronizar: sincronização | aguardando envio e restaurar', async () => {
    await montar(SyncView, 'Aguardando envio')
    emColunas(host.querySelector('section.panel')!, secao('Aguardando envio'))
    emColunas(host.querySelector('section.panel')!, secao('Restaurar o aplicativo'))
  })

  it('Configuração: servidor | informações', async () => {
    await montar(ConfigView, 'Servidor')
    emColunas(secao('Servidor'), host.querySelector('dl')!)
  })

  it('Visão geral (OS): hoje | últimos lançamentos', async () => {
    await montar(OsView, 'OS 10')
    emColunas(host.querySelector('section[aria-label="Hoje"]')!, secao('Últimos lançamentos'))
  })

  it('Lançar despesa: dados | foto', async () => {
    await montar(DespesasView, 'Foto da nota fiscal')
    emColunas(host.querySelector('section.panel')!, secao('Foto da nota fiscal'))
  })

  it('Cadastro de cliente: até ~1100 px, documento e informações | endereço e contato', async () => {
    await montar(CadastroClienteView, 'Endereço')
    expect(host.querySelector('.page')!.classList).toContain('desk:max-w-[70rem]')
    emColunas(secao('Documento'), secao('Endereço'))
    emColunas(secao('Informações do cliente'), secao('Contato'))
  })

  it('Cadastro de cliente: o resumo de erros fica acima das colunas', async () => {
    await montar(CadastroClienteView, 'Endereço')
    ;[...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Cadastrar cliente'))!.click()
    await vi.waitFor(() => expect(host.textContent).toMatch(/Faltam \d+ campos/))
    const resumo = host.querySelector('[aria-labelledby="resumo-erros"]')!
    expect(resumo.closest('.xl\\:grid')).toBeNull()
  })

  it('Título, Venda e Diário continuam numa coluna', async () => {
    await montar(TituloView, 'Parcela um')
    expect(host.querySelector('.xl\\:grid')).toBeNull()
    app!.unmount(); host.remove()
    await montar(VendaView, '1 item')
    expect(host.querySelector('.xl\\:grid')).toBeNull()
    app!.unmount(); host.remove()
    await montar(DiarioView, 'Horários')
    expect(host.querySelector('.xl\\:grid')).toBeNull()
  })
})

describe('Início', () => {
  it('até 1280 px, conta, indicadores e atalhos | últimos pedidos', async () => {
    await inserir('ped', { idpedido: 1, numpedido: '0000000001', clifor: 1, data: '2026-12-05', total: 120, status: 'F' })
    await montar(HomeView, 'Últimos pedidos')
    await vi.waitFor(() => expect(host.textContent).toContain('Alfa'))
    expect(host.querySelector('.page')!.classList).toContain('desk:max-w-[80rem]')
    const ultimos = secao('Últimos pedidos')
    emColunas(host.querySelector('section[aria-label="Conta e sincronização"]')!, ultimos)
    emColunas(host.querySelector('section[aria-labelledby="hero-title"]')!, ultimos)
    const atalho = [...host.querySelectorAll('a')].find((a) => a.textContent?.includes('Novo cliente'))!
    emColunas(atalho, ultimos)
  })

  it('sem pedidos, o estado vazio fica na coluna da direita', async () => {
    await montar(HomeView, 'Nenhum pedido ainda')
    const vazio = [...host.querySelectorAll('p')].find((p) => p.textContent?.includes('Nenhum pedido ainda'))!
    emColunas(host.querySelector('section[aria-labelledby="hero-title"]')!, vazio)
  })
})

describe('Objetivos', () => {
  it('os objetivos ficam em grade de cartões, e o detalhe abre dentro do cartão', async () => {
    await montar(MetasView, 'FERRAGENS')
    const item = [...host.querySelectorAll('li')].find((l) => l.textContent?.includes('FERRAGENS'))!
    const lista = item.parentElement!
    expect(lista.classList).toContain('desk:grade-cartoes')
    // Abrir um cartão não estica os vizinhos da mesma linha.
    expect(lista.classList).toContain('desk:items-start')
    expect([...lista.children].every((c) => c.tagName === 'LI')).toBe(true)
    item.querySelector('button')!.click()
    await vi.waitFor(() => expect(item.textContent).toContain('Faltante'))
    expect(item.textContent).toContain('% faltante')
  })
})
