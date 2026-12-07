import { createApp, h } from 'vue'
import { expect, it, vi } from 'vitest'

const desktop = vi.hoisted(() => ({ useDesktop: vi.fn(() => false) }))
vi.mock('../../composables/useDesktop', () => desktop)

import DesktopGrupo from './DesktopGrupo.vue'

function montar() {
  const host = document.createElement('section')
  const app = createApp({
    render: () => h(DesktopGrupo, { class: 'x' }, { default: () => [h('p', 'a'), h('p', 'b')] }),
  })
  app.mount(host)
  return { host, app }
}

it('no celular não acrescenta elemento: os filhos ficam direto no pai', () => {
  desktop.useDesktop.mockReturnValue(false)
  const { host, app } = montar()
  expect(host.innerHTML).toBe('<p>a</p><p>b</p>')
  app.unmount()
})

it('no desktop envolve os filhos num div com as classes recebidas', () => {
  desktop.useDesktop.mockReturnValue(true)
  const { host, app } = montar()
  expect(host.innerHTML).toBe('<div class="x"><p>a</p><p>b</p></div>')
  app.unmount()
})
