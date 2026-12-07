import { createApp, defineComponent, nextTick } from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import { LARGURA_LARGA, useTelaLarga } from './useTelaLarga'

afterEach(() => vi.unstubAllGlobals())

/** matchMedia falso cujo resultado o teste troca e avisa pelo evento change. */
function midia(inicial: boolean) {
  const ouvintes = new Set<(e: { matches: boolean }) => void>()
  const lista = {
    matches: inicial,
    addEventListener: (_: string, f: (e: { matches: boolean }) => void) => ouvintes.add(f),
    removeEventListener: (_: string, f: (e: { matches: boolean }) => void) => ouvintes.delete(f),
  }
  const matchMedia = vi.fn(() => lista)
  vi.stubGlobal('matchMedia', matchMedia)
  return {
    matchMedia,
    ouvintes,
    mudar(valor: boolean) {
      lista.matches = valor
      ouvintes.forEach((f) => f({ matches: valor }))
    },
  }
}

function montar(minimo?: number) {
  let estado!: ReturnType<typeof useTelaLarga>
  const app = createApp(defineComponent({ setup() { estado = useTelaLarga(minimo); return () => null } }))
  app.mount(document.createElement('div'))
  return { estado, app }
}

it('tela larga a partir de 1024 px, acompanhando a janela', async () => {
  const m = midia(true)
  const { estado, app } = montar()
  expect(m.matchMedia).toHaveBeenCalledWith(`(min-width: ${LARGURA_LARGA}px)`)
  expect(LARGURA_LARGA).toBe(1024)
  expect(estado.telaLarga.value).toBe(true)

  m.mudar(false)
  await nextTick()
  expect(estado.telaLarga.value).toBe(false)

  app.unmount()
  expect(m.ouvintes.size).toBe(0)
})

it('sem matchMedia é tela estreita', () => {
  vi.stubGlobal('matchMedia', undefined)
  const { estado, app } = montar()
  expect(estado.telaLarga.value).toBe(false)
  app.unmount()
})

it('aceita outra largura mínima', () => {
  const m = midia(false)
  const { app } = montar(1280)
  expect(m.matchMedia).toHaveBeenCalledWith('(min-width: 1280px)')
  app.unmount()
})
