// O DOM das listas no celular, gravado antes da fase 2 do layout desktop. Estes snapshots nunca
// são regravados: se quebrarem, uma mudança para o desktop alterou o celular.
import { createPinia, setActivePinia } from 'pinia'
import { createApp, h, type Component } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { abrirBanco, inserir } from '../test/sqlite'
import { semDesk } from '../test/semDesk'
import { useAuthStore } from '../stores/auth'
import ConsultaClientesView from './ConsultaClientesView.vue'
import ConsultaProdutosView from './ConsultaProdutosView.vue'
import ConsultaPedidosView from './ConsultaPedidosView.vue'
import ConsultaTitulosView from './ConsultaTitulosView.vue'
import HistoricoVendasView from './HistoricoVendasView.vue'
import AgendaView from './AgendaView.vue'
import MetasView from './MetasView.vue'

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { idcliente: '1' }, query: { fantasia: 'Alfa' } }),
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  RouterLink: { props: ['to'], render() { return h('a', { href: '#' }, (this as any).$slots.default?.()) } },
}))
vi.mock('../components/Sidebar.vue', () => ({ default: { render: () => null } }))
vi.mock('../db/connection', () => import('../test/sqlite'))
vi.mock('../services/sync/context', () => ({ call: vi.fn().mockResolvedValue('') }))
vi.mock('../services/sync/helpers', async (orig) => ({ ...(await orig<object>()), rowChildren: () => [] }))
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

let app: ReturnType<typeof createApp> | null = null
let host: HTMLElement

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-07T10:00:00'))
  await abrirBanco()
  await inserir('clifor', { clifor: 1, codigo: 1, fantasia: 'Alfa', razao: 'ALFA LTDA', cidade: 'Joinville', estado: 'SC', endereco: 'Rua A', numero: '10', ddd: '47', tel1: '33334444' })
  await inserir('clifor', { clifor: 2, codigo: 2, fantasia: 'Beta', razao: 'BETA SA', cidade: 'Blumenau', estado: 'SC' })
})

afterEach(() => {
  app?.unmount()
  app = null
  host?.remove()
  vi.useRealTimers()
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

/** Abre a folha de filtros pelo botão da barra e devolve o HTML da folha. */
async function folhaDeFiltros(): Promise<string> {
  const botao = [...host.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Filtros'))
  botao!.click()
  await vi.waitFor(() => {
    const d = document.body.querySelector('[role="dialog"]')
    expect(d).not.toBeNull()
    expect(document.body.innerHTML).not.toMatch(/sheet-enter/)
  })
  return semDesk(document.body.querySelector('.sheet-root')!.outerHTML)
}

it('Clientes', async () => {
  await inserir('titulos', { clifor: 1, numero: '1', valor: 10, vencimento: '2026-12-01' })
  await montar(ConsultaClientesView, 'Beta')
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
  expect(await folhaDeFiltros()).toMatchSnapshot()
})

it('Produtos', async () => {
  for (const codigo of ['A', 'B']) await inserir('produtos', { codigo, descricao: codigo, descred: `Produto ${codigo}`, comprado: 3 })
  await montar(ConsultaProdutosView, 'Produto B')
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})

it('Pedidos', async () => {
  await inserir('ped', { numpedido: '0000000001', clifor: 1, data: '2026-12-01', total: 100, status: 'A' })
  await inserir('ped', { numpedido: '0000000002', clifor: 2, data: '2026-12-02', total: 250.5, status: 'V' })
  await inserir('ped', { numpedido: '0000000003', clifor: 1, data: '2026-12-03', total: 80, status: 'S', lancto: 9, sefaz: '100', file: 'x.pdf' })
  for (const numpedido of ['0000000001', '0000000002', '0000000003']) await inserir('mped', { numpedido, codproduto: 'A', qtd: 1 })
  await montar(ConsultaPedidosView, '0000000003')
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
  expect(await folhaDeFiltros()).toMatchSnapshot()
})

it('Títulos do cliente', async () => {
  await inserir('titulos', { clifor: 1, numero: '11', valor: 10, vencimento: '2026-12-01', cobranca: 'BOLETO', empresa: 1 })
  await inserir('titulos', { clifor: 1, numero: '12', valor: 20, vencimento: '2026-12-20', cobranca: 'BOLETO', empresa: 1 })
  await montar(ConsultaTitulosView, 'Nº 12')
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})

it('Histórico de vendas', async () => {
  await inserir('histvenda', { clifor: 1, lancto: 1, pedido: 501, data: '2026-12-02', total: 300, quantidade: 3 })
  await inserir('histitens', { lancto: 1, pedido: 501, produto: 'A', faturamento: 'S', quant: 3, vltotal: 300 })
  await montar(HistoricoVendasView, 'Alfa')
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})

it('Agenda', async () => {
  await inserir('visitas', { clifor: 1, data_agenda: '2026-12-07', hora: '09:00' })
  await inserir('visitas', { clifor: 2, data_agenda: '2026-12-08', atendido: 'S', data: '2026-12-08' })
  await montar(AgendaView, 'Beta')
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
  expect(await folhaDeFiltros()).toMatchSnapshot()
})

it('Objetivos', async () => {
  await montar(MetasView, 'FERRAGENS')
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})
