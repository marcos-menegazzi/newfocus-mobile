// O DOM no celular das telas da fase 3 do layout desktop (Início, cadastro, detalhes, sincronização,
// configuração e OS), gravado antes da fase 3. Estes snapshots nunca são regravados: se quebrarem,
// uma mudança para o desktop alterou o celular.
import { createPinia, setActivePinia } from 'pinia'
import { createApp, h, type Component } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { abrirBanco, inserir } from '../test/sqlite'
import { semDesk } from '../test/semDesk'
import { useAuthStore } from '../stores/auth'
import HomeView from './HomeView.vue'
import CadastroClienteView from './CadastroClienteView.vue'
import ProdutoView from './ProdutoView.vue'
import TituloView from './TituloView.vue'
import VendaView from './VendaView.vue'
import SyncView from './SyncView.vue'
import ConfigView from './ConfigView.vue'
import OsView from './OsView.vue'
import DiarioView from './DiarioView.vue'
import DespesasView from './DespesasView.vue'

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
vi.mock('../services/os', async (orig) => ({
  ...(await orig<object>()),
  listarHistorico: vi.fn().mockResolvedValue([
    { os: 'OS 10', codigo: '1', tipo: 'D', funcionario: 'JOAO', data: '07/12/2026', valor: '45,00', registro: '100' },
    { os: 'OS 11', codigo: '2', tipo: 'O', funcionario: 'MARIA', data: '05/12/2026', valor: '', registro: '101' },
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
  await inserir('ped', { idpedido: 1, numpedido: '0000000001', clifor: 1, data: '2026-12-05', total: 120, status: 'F' })
})

afterEach(() => {
  app?.unmount()
  app = null
  host?.remove()
  vi.useRealTimers()
})

async function montar(view: Component, espera: string): Promise<string> {
  host = document.createElement('div')
  document.body.appendChild(host)
  const pinia = createPinia()
  setActivePinia(pinia)
  useAuthStore().usuario = { codlic: 1, usuario: 'VENDEDOR', estoque: 'N' } as any
  app = createApp(view).use(pinia)
  app.mount(host)
  await vi.waitFor(() => expect(host.textContent).toContain(espera))
  return semDesk(host.innerHTML)
}

it('Início', async () => {
  expect(await montar(HomeView, 'Alfa')).toMatchSnapshot()
})

it('Cadastro de cliente (novo)', async () => {
  expect(await montar(CadastroClienteView, 'Endereço')).toMatchSnapshot()
})

it('Produto', async () => {
  await inserir('produtos', { codigo: 'P1', descricao: 'BATERIA 60AH', descred: 'Bateria 60Ah', barras: '789', peso: 15, observacao: 'Garantia de 1 ano' })
  await inserir('empresas', { empresa: 1, fantasia: 'Matriz' })
  await inserir('estoque', { codigo: 'P1', empresa: 1, estoque: 8 })
  await inserir('tpreco', { codigo: 1, descricao: 'Tabela A' })
  await inserir('mvtpreco', { tabela_codigo: 1, produto: 'P1', venda: 100, minimo: 90, maximo: 120 })
  expect(await montar(ProdutoView, 'Tabela A')).toMatchSnapshot()
})

it('Título', async () => {
  await inserir('titulos', { idtitulo: 1, clifor: 1, numero: '500/1', empresa: 1, valor: 75, vencimento: '2026-12-01', obs: 'Parcela um' })
  expect(await montar(TituloView, 'Parcela um')).toMatchSnapshot()
})

it('Venda', async () => {
  await inserir('histvenda', { pedido: 77, lancto: 1 })
  await inserir('histitens', { pedido: 77, lancto: 1, sequencia: 1, produto: 'P1', descricao: 'Bateria 60Ah', quant: 1, vlunit: 150, vltotal: 150, faturamento: 'S' })
  expect(await montar(VendaView, '1 item')).toMatchSnapshot()
})

it('Sincronizar', async () => {
  expect(await montar(SyncView, 'Aguardando envio')).toMatchSnapshot()
})

it('Configuração', async () => {
  // A hora da compilação muda a cada execução dos testes.
  const html = (await montar(ConfigView, 'Servidor')).replace(/compilada em [^<]*/, 'compilada em (data)')
  expect(html).toMatchSnapshot()
})

it('Visão geral (OS)', async () => {
  expect(await montar(OsView, 'OS 11')).toMatchSnapshot()
})

it('Diário de obra', async () => {
  expect(await montar(DiarioView, 'Horários')).toMatchSnapshot()
})

it('Lançar despesa', async () => {
  expect(await montar(DespesasView, 'Foto da nota fiscal')).toMatchSnapshot()
})
