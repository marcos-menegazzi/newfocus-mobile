// O DOM do Novo Pedido no celular, gravado antes do layout desktop. Estes snapshots nunca
// são regravados: se quebrarem, uma mudança para o desktop alterou o celular.
import { Capacitor } from '@capacitor/core'
import { createPinia } from 'pinia'
import { createApp, nextTick } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { query, run } from '../db/connection'
import { semDesk } from '../test/semDesk'
import NovoPedidoView from './NovoPedidoView.vue'

vi.mock('vue-router', () => ({
  useRoute: () => ({ name: 'pedido-edit', params: { numpedido: '0000000001' } }),
  useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('../components/Sidebar.vue', () => ({ default: { render: () => null } }))
vi.mock('../db/connection', () => ({ query: vi.fn(), run: vi.fn(), saveWebDb: vi.fn() }))
vi.mock('@capacitor/app', () => ({ App: { addListener: vi.fn().mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) }) } }))

const ITEM = {
  idpedido: 1, numpedido: '0000000001', codproduto: '10', descricao: 'PARAFUSO SEXTAVADO 1/4',
  qtd: 2, unidade: '', vlunit: 8.9, vltotal: 17.8, descto: 0, peso: 0.1, flex: 0, condicao: 1, tabela: 1,
}
const PRODUTOS = [
  { codigo: '10', descricao: 'PARAFUSO SEXTAVADO 1/4', descvis: 'PARAFUSO SEXTAVADO 1/4', estoque: 120, venda: 8.9, minimo: 8, maximo: 12, comprado: 4, tabela: 1, observacao: '' },
  { codigo: '11', descricao: 'PORCA 1/4', descvis: 'PORCA 1/4', estoque: 300, venda: 1.25, minimo: 1, maximo: 2, comprado: 0, tabela: 1, observacao: 'Vende em caixa' },
]

let app: ReturnType<typeof createApp> | null = null
let host: HTMLElement

function pedido(etapa: number) {
  vi.mocked(query).mockImplementation(async (sql: string) => {
    if (sql.startsWith('SELECT p.*, c.inativo')) {
      return [{ numpedido: '0000000001', etapa, status: 'A', tabela: 1, tipo: 'S', data: '2026-12-07', clifor: 5 }]
    }
    if (sql.includes('FROM mped m, produtos p')) return [ITEM]
    if (sql.startsWith('SELECT x.*, m.venda')) return PRODUTOS.map((p) => ({ ...p }))
    return []
  })
}

async function montar(etapa: number) {
  pedido(etapa)
  host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp(NovoPedidoView).use(createPinia())
  app.mount(host)
  const etapaAtual = () => host.querySelector('[aria-current="step"]')?.textContent ?? ''
  const nomes = ['Cliente', 'Produtos', 'Pagamento', 'Revisão']
  await vi.waitFor(() => expect(etapaAtual()).toContain(nomes[etapa]))
  await vi.waitFor(() => expect(host.querySelector('[aria-busy="true"], .animate-pulse')).toBeNull())
  await nextTick()
}

/** Ao entrar na etapa Produtos o pedido já busca com o termo vazio: espera os cartões. */
async function esperarProdutos() {
  await vi.waitFor(() => expect(host.textContent).toContain('PORCA 1/4'))
  await nextTick()
}

beforeEach(() => {
  vi.mocked(run).mockResolvedValue({ changes: 1 } as any)
  vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android')
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
})

afterEach(() => {
  app?.unmount()
  app = null
  host?.remove()
  vi.restoreAllMocks()
})

it.each([0, 2, 3])('etapa %i no celular', async (etapa) => {
  await montar(etapa)
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})

it('etapa Produtos com resultado de busca, no celular', async () => {
  await montar(1)
  await esperarProdutos()
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})

it('etapa Produtos na aba No pedido, no celular', async () => {
  await montar(1)
  const aba = [...host.querySelectorAll<HTMLElement>('[role="radio"], button')].find((b) => b.textContent?.includes('No pedido'))!
  aba.click()
  await vi.waitFor(() => expect(host.querySelector('button[aria-label^="Editar"]')).not.toBeNull())
  await nextTick()
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})
