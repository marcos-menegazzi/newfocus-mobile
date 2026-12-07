// O DOM do AppShell no celular e no tablet, gravado antes do layout desktop. Estes snapshots
// nunca são regravados: se quebrarem, uma mudança para o desktop alterou o celular.
import { createPinia } from 'pinia'
import { createApp, h, nextTick } from 'vue'
import { createRouter, createWebHashHistory, RouterView } from 'vue-router'
import { afterEach, expect, it, vi } from 'vitest'
import { useAuthStore } from '../stores/auth'
import { semDesk } from '../test/semDesk'
import AppShell from './AppShell.vue'

vi.mock('../db/connection', () => ({ query: vi.fn().mockResolvedValue([]), run: vi.fn() }))

let app: ReturnType<typeof createApp> | null = null
afterEach(() => {
  app?.unmount()
  app = null
  vi.unstubAllGlobals()
})

async function montar({ back, larga }: { back: boolean; larga: boolean }) {
  vi.stubGlobal('matchMedia', () => ({ matches: larga, addEventListener() {}, removeEventListener() {} }))
  const tela = {
    render: () => h(AppShell, { title: 'Tela', subtitle: 'Sub', back }, {
      actions: () => h('button', { class: 'icon-btn' }, 'A'),
      default: () => h('div', { class: 'page' }, [h('p', 'conteúdo')]),
      footer: () => h('button', { class: 'btn btn-primary w-full' }, 'Salvar'),
    }),
  }
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/', name: 'home', component: tela },
      ...['pedidos', 'pedido-novo', 'agenda', 'clientes', 'config', 'historico-vendas', 'metas', 'os',
        'os-despesas', 'os-diario', 'os-historico', 'produtos', 'sync'].map((name) => ({ path: `/${name}`, name, component: tela })),
    ],
  })
  await router.push('/')
  const pinia = createPinia()
  useAuthStore(pinia).usuario = { snos: 'N' } as any
  const host = document.createElement('div')
  app = createApp({ render: () => h(RouterView) }).use(pinia).use(router)
  app.mount(host)
  await nextTick()
  return host
}

it.each([
  { back: false, larga: false },
  { back: true, larga: false },
  { back: false, larga: true },
  { back: true, larga: true },
])('AppShell fora do desktop: back=$back, tela larga=$larga', async (caso) => {
  const host = await montar(caso)
  expect(semDesk(host.innerHTML)).toMatchSnapshot()
})
