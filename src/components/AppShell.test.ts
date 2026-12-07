import { createPinia } from 'pinia'
import { createApp, h, nextTick } from 'vue'
import { createRouter, createWebHashHistory, RouterView } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ESTADO_VOLTA_AO_INICIO } from '../lib/navegacao'
import { useAuthStore } from '../stores/auth'
import AppShell from './AppShell.vue'

vi.mock('../db/connection', () => ({ query: vi.fn().mockResolvedValue([]), run: vi.fn() }))
const desktop = vi.hoisted(() => ({ useDesktop: vi.fn(() => false) }))
vi.mock('../composables/useDesktop', () => desktop)

let app: ReturnType<typeof createApp> | null = null
afterEach(() => {
  app?.unmount()
  app = null
  vi.unstubAllGlobals()
  desktop.useDesktop.mockReturnValue(false)
})

async function montar({ back = true, larga = false, rodape = false } = {}) {
  if (larga) {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  }
  const tela = {
    render: () => h(AppShell, { title: 'Tela', back }, rodape
      ? { footer: () => h('button', { class: 'btn btn-primary w-full' }, 'Salvar') }
      : undefined),
  }
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/', name: 'home', component: tela },
      { path: '/pedidos', name: 'pedidos', component: tela },
      { path: '/pedidos/novo', name: 'pedido-novo', component: tela },
      { path: '/pedidos/:numpedido', name: 'pedido-edit', component: tela },
      { path: '/agenda', name: 'agenda', component: tela },
      { path: '/clientes', name: 'clientes', component: tela },
      { path: '/config', name: 'config', component: tela },
      { path: '/historico-vendas', name: 'historico-vendas', component: tela },
      { path: '/metas', name: 'metas', component: tela },
      { path: '/os', name: 'os', component: tela },
      { path: '/os-despesas', name: 'os-despesas', component: tela },
      { path: '/os-diario', name: 'os-diario', component: tela },
      { path: '/os-historico', name: 'os-historico', component: tela },
      { path: '/produtos', name: 'produtos', component: tela },
      { path: '/sync', name: 'sync', component: tela },
    ],
  })
  await router.push('/')
  const pinia = createPinia()
  useAuthStore(pinia).usuario = { snos: 'N' } as any
  const host = document.createElement('div')
  app = createApp({ render: () => h(RouterView) }).use(pinia).use(router)
  app.mount(host)
  await nextTick()
  const voltar = () => host.querySelector<HTMLButtonElement>('button[aria-label="Voltar"]')!.click()
  return { router, voltar, host }
}

it('o novo pedido aberto de dentro de um pedido volta ao início', async () => {
  const { router, voltar } = await montar()
  await router.push({ name: 'pedidos' })
  await router.push({ name: 'pedido-edit', params: { numpedido: '7' } })
  await router.replace({ name: 'pedido-novo', state: ESTADO_VOLTA_AO_INICIO })
  // Ao ganhar número, a URL passa a ser a do próprio pedido: o destino do Voltar não muda.
  await router.replace({ name: 'pedido-edit', params: { numpedido: '8' } })
  voltar()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
})

it('um pedido aberto da lista volta para a lista', async () => {
  const { router, voltar } = await montar()
  await router.push({ name: 'pedidos' })
  await router.push({ name: 'pedido-edit', params: { numpedido: '7' } })
  voltar()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('pedidos'))
})

describe('tela larga', () => {
  it('numa tela de detalhe mostra o menu lateral fixo, sem barra inferior', async () => {
    const { host } = await montar({ back: true, larga: true })
    const menu = host.querySelector('aside[aria-label="Menu"]')
    expect(menu).not.toBeNull()
    expect(menu!.getAttribute('role')).toBeNull()
    expect(menu!.hasAttribute('inert')).toBe(false)
    expect(host.querySelector('button[aria-label="Fechar menu"]')).toBeNull()
    expect(host.querySelector('[role="dialog"]')).toBeNull()
    expect(host.querySelector('nav[aria-label="Principal"]')).toBeNull()
  })

  it('o menu lateral leva também às telas que no celular ficam na barra inferior', async () => {
    const { host } = await montar({ back: true, larga: true })
    const itens = [...host.querySelectorAll('aside[aria-label="Menu"] nav button')].map((b) => b.textContent?.trim())
    expect(itens.slice(0, 4)).toEqual(['Início', 'Pedidos', 'Clientes', 'Produtos'])
    expect(itens).toContain('Novo pedido')
    expect(itens).toContain('Sincronizar')
  })

  it('numa tela de primeiro nível também não tem barra inferior', async () => {
    const { host } = await montar({ back: false, larga: true })
    expect(host.querySelector('aside[aria-label="Menu"]')).not.toBeNull()
    expect(host.querySelector('nav[aria-label="Principal"]')).toBeNull()
  })

  it('em tela estreita segue com a barra inferior e o menu em gaveta', async () => {
    const { host } = await montar({ back: false, larga: false })
    expect(host.querySelector('nav[aria-label="Principal"]')).not.toBeNull()
    expect(host.querySelector('aside[aria-label="Menu"]')!.getAttribute('role')).toBe('dialog')
  })
})

describe('desktop', () => {
  it('em tela larga o conteúdo usa a largura da janela, até 100 rem', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host } = await montar({ back: false, larga: true })
    expect(host.querySelector('main')!.classList.contains('max-w-[100rem]')).toBe(true)
  })

  it('fora do desktop a tela larga (tablet) continua limitada como antes', async () => {
    const { host } = await montar({ back: false, larga: true })
    expect(host.querySelector('main')!.classList.contains('max-w-4xl')).toBe(true)
  })

  it('o conteúdo do rodapé fica à direita, do tamanho do que mostra', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const { host } = await montar({ back: true, larga: true, rodape: true })
    const salvar = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Salvar')!
    expect(salvar.parentElement!.classList.contains('ml-auto')).toBe(true)
    expect(salvar.parentElement!.classList).toContain('w-fit')
    expect(salvar.parentElement!.classList).toContain('min-w-72')
  })
})
