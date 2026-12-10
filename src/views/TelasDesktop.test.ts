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

/** Simula a largura da janela para os `useTelaLarga` (matchMedia com min-width). */
function janela(largura: number) {
  window.matchMedia = ((q: string) => ({
    matches: largura >= Number(q.match(/min-width:\s*(\d+)px/)?.[1] ?? 0),
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as any
}

describe('Início', () => {
  afterEach(() => { delete (window as any).matchMedia })

  it('conta e sincronização numa faixa, indicadores com os atalhos à direita e os pedidos embaixo', async () => {
    await inserir('ped', { idpedido: 1, numpedido: '0000000001', clifor: 1, data: '2026-12-05', total: 120, status: 'F' })
    await montar(HomeView, 'Últimos pedidos')
    await vi.waitFor(() => expect(host.textContent).toContain('Alfa'))
    const page = host.querySelector('.page')!
    // A largura de Pedidos: a do shell, sem limite próprio.
    expect(page.className).toBe('page')

    const faixa = host.querySelector('section[aria-label="Conta e sincronização"]')!
    expect(faixa.classList).toContain('desk:lg:flex')
    expect(faixa.parentElement).toBe(page)

    // Indicadores e atalhos lado a lado, os atalhos na coluna estreita da direita.
    const hero = host.querySelector('section[aria-labelledby="hero-title"]')!
    const grade = hero.parentElement!
    expect(grade.classList).toContain('md:grid')
    expect(grade.classList).toContain('md:grid-cols-[minmax(0,1fr)_16rem]')
    const atalho = [...host.querySelectorAll('a')].find((a) => a.textContent?.includes('Novo cliente'))!
    expect(atalho.parentElement!.parentElement).toBe(grade)
    expect(atalho.parentElement!.classList).toContain('desk:md:grid-cols-1')

    // Os últimos pedidos ficam embaixo, na largura toda.
    const ultimos = secao('Últimos pedidos')
    expect(ultimos.parentElement).toBe(page)
    expect(faixa.compareDocumentPosition(ultimos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(grade.compareDocumentPosition(ultimos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(ultimos.querySelector('table')).toBeNull()
  })

  it('com a janela a partir de 1024 px, os últimos pedidos viram tabela', async () => {
    janela(1280)
    await inserir('ped', { idpedido: 1, numpedido: '0000000001', clifor: 1, data: '2026-12-05', total: 120, status: 'F' })
    await montar(HomeView, 'Últimos pedidos')
    await vi.waitFor(() => expect(host.querySelector('table.tabela')).not.toBeNull())
    const linha = host.querySelector('tbody tr')!
    expect(linha.textContent).toContain('0000000001')
    expect(linha.textContent).toContain('Alfa')
    expect(linha.textContent).toContain('120,00')
    expect(linha.textContent).toContain('Finalizado')
    expect(host.querySelector('[aria-label="Abrir pedido 0000000001"]')).not.toBeNull()
  })

  it('abaixo de 1024 px, os últimos pedidos continuam em lista', async () => {
    janela(1000)
    await inserir('ped', { idpedido: 1, numpedido: '0000000001', clifor: 1, data: '2026-12-05', total: 120, status: 'F' })
    await montar(HomeView, 'Últimos pedidos')
    await vi.waitFor(() => expect(host.textContent).toContain('Alfa'))
    expect(host.querySelector('table')).toBeNull()
    expect(secao('Últimos pedidos').querySelector('ul.list')).not.toBeNull()
  })

  it('a faixa de sincronização fala em clicar, não em tocar', async () => {
    await inserir('ped', { idpedido: 1, numpedido: '0000000001', clifor: 1, data: '2026-12-05', total: 120, status: 'F' })
    await montar(HomeView, 'aguardando envio')
    const faixa = host.querySelector('section[aria-label="Conta e sincronização"]')!
    expect(faixa.textContent).toContain('Clique para sincronizar')
    expect(faixa.textContent).not.toContain('Toque')
  })

  it('sem pedidos, o estado vazio fica embaixo, na largura toda', async () => {
    await montar(HomeView, 'Nenhum pedido ainda')
    expect(secao('Últimos pedidos').parentElement).toBe(host.querySelector('.page'))
  })
})

describe('Sincronizar', () => {
  it('usa a mesma largura de Pedidos (a do shell, sem limite próprio)', async () => {
    await montar(SyncView, 'Aguardando envio')
    expect(host.querySelector('.page')!.className).toBe('page')
  })

  it('o botão fica na linha do estado e as opções em grade', async () => {
    await montar(SyncView, 'Aguardando envio')
    const painel = host.querySelector('section.panel')!
    expect(painel.classList).toContain('desk:md:grid')
    const botao = [...painel.querySelectorAll('button')].find((b) => b.textContent?.includes('Sincronizar agora'))!
    expect(botao.classList).toContain('desk:md:row-start-1')
    expect(botao.classList).toContain('desk:md:w-auto')
    const opcoes = painel.querySelector('fieldset > div')!
    expect(opcoes.children).toHaveLength(6)
    expect(opcoes.classList).toContain('desk:md:grid-cols-2')
    expect(opcoes.classList).toContain('desk:xl:grid-cols-3')
  })

  it('as pendências ficam lado a lado e o Restaurar numa linha, com o texto agrupado', async () => {
    await montar(SyncView, 'Aguardando envio')
    expect(secao('Aguardando envio').querySelector('ul')!.classList).toContain('desk:lg:grid-cols-3')
    const restaurar = secao('Restaurar o aplicativo')
    expect(restaurar.classList).toContain('desk:md:flex')
    const texto = restaurar.querySelector('h2')!.parentElement!
    expect(texto).not.toBe(restaurar)
    expect(texto.textContent).toContain('Apaga todos os dados')
  })
})

describe('Configuração', () => {
  it('usa a largura de Pedidos, com o servidor numa linha e as informações em células', async () => {
    await montar(ConfigView, 'Servidor')
    // Pela largura do conteúdo (sem o menu lateral), não da janela: com o menu fixo, entre
    // 1024 e ~1200 px o título do servidor ficava com 0 px.
    expect(host.querySelector('.page')!.className).toBe('page desk:@container')
    const servidor = secao('Servidor')
    expect(servidor.classList).toContain('desk:@xl:grid')
    expect(servidor.classList).toContain('desk:@xl:grid-cols-[minmax(0,1fr)_auto]')
    expect(servidor.classList).toContain('desk:@4xl:grid-cols-[minmax(14rem,1fr)_minmax(0,36rem)_auto]')
    expect(servidor.firstElementChild!.classList).toContain('desk:@xl:col-span-2')
    const dl = host.querySelector('dl')!
    expect(dl.classList).toContain('desk:@xl:flex-wrap')
    for (const celula of dl.children) expect(celula.classList).toContain('desk:@xl:flex-col')
  })

  it('a versão do app tem o botão Verificar atualizações', async () => {
    await montar(ConfigView, 'Servidor')
    const versao = [...host.querySelectorAll('dl > div')].find((d) => d.textContent?.includes('Versão do app'))!
    const botao = [...versao.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Verificar atualizações')
    expect(botao).toBeDefined()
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
