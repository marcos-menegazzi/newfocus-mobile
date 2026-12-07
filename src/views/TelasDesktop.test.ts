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
