import { createApp, h, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PainelFiltros from './PainelFiltros.vue'

const desktop = vi.hoisted(() => ({ useDesktop: vi.fn(() => false) }))
vi.mock('../../composables/useDesktop', () => desktop)

let app: ReturnType<typeof createApp> | null = null
afterEach(() => {
  app?.unmount()
  app = null
  document.body.innerHTML = ''
  desktop.useDesktop.mockReturnValue(false)
})

function montar(onLimpar = vi.fn()) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  app = createApp({
    render: () => h(PainelFiltros, { open: true, title: 'Filtrar pedidos', onLimpar }, {
      default: () => h('p', { class: 'campo' }, 'Situação'),
      footer: () => h('button', { class: 'aplicar' }, 'Aplicar filtros'),
    }),
  })
  app.mount(host)
  return host
}

describe('PainelFiltros', () => {
  it('no celular é a folha de sempre, com título e rodapé', async () => {
    const host = montar()
    await nextTick()
    const dialog = document.body.querySelector('[role="dialog"]')
    expect(dialog?.textContent).toContain('Filtrar pedidos')
    expect(dialog?.querySelector('.campo')).not.toBeNull()
    expect(dialog?.querySelector('.aplicar')).not.toBeNull()
    expect(host.querySelector('section[aria-label="Filtros"]')).toBeNull()
  })

  it('no desktop vira uma barra na página, sem folha nem Aplicar', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const limpar = vi.fn()
    const host = montar(limpar)
    await nextTick()
    const barra = host.querySelector('section[aria-label="Filtros"]')
    expect(barra?.querySelector('.campo')).not.toBeNull()
    expect(barra?.querySelector('.aplicar')).toBeNull()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    const botao = [...barra!.querySelectorAll('button')].find((b) => b.textContent?.includes('Limpar filtros'))
    botao!.click()
    expect(limpar).toHaveBeenCalledTimes(1)
  })
})
