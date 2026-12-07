import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useFilters } from './useFilters'

const desktop = vi.hoisted(() => ({ useDesktop: vi.fn(() => false) }))
vi.mock('./useDesktop', () => desktop)

const PADRAO = { col: 'nome', status: '' }

afterEach(() => desktop.useDesktop.mockReturnValue(false))

describe('no celular', () => {
  it('edita um rascunho e só aplica ao confirmar', async () => {
    const aplicar = vi.fn()
    const f = useFilters({ ...PADRAO }, aplicar)
    expect(f.draft).not.toBe(f.filtros)
    f.abrir()
    f.draft.status = 'V'
    await nextTick()
    expect(aplicar).not.toHaveBeenCalled()
    expect(f.filtros.status).toBe('')
    f.aplicar()
    expect(f.filtros.status).toBe('V')
    expect(aplicar).toHaveBeenCalledTimes(1)
  })

  it('remover um filtro aplica uma vez', async () => {
    const aplicar = vi.fn()
    const f = useFilters({ ...PADRAO }, aplicar)
    f.filtros.status = 'V'
    f.remover('status')
    await nextTick()
    expect(f.filtros.status).toBe('')
    expect(aplicar).toHaveBeenCalledTimes(1)
  })
})

describe('no desktop', () => {
  it('o rascunho é o próprio filtro e cada mudança aplica uma vez', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const aplicar = vi.fn()
    const f = useFilters({ ...PADRAO }, aplicar)
    expect(f.draft).toBe(f.filtros)
    f.draft.status = 'V'
    f.draft.col = 'cliente'
    await nextTick()
    expect(aplicar).toHaveBeenCalledTimes(1)
    expect(f.filtros).toMatchObject({ status: 'V', col: 'cliente' })
  })

  it('remover e limpar voltam ao padrão com uma busca só', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const aplicar = vi.fn()
    const f = useFilters({ ...PADRAO }, aplicar)
    f.filtros.status = 'V'
    await nextTick()
    aplicar.mockClear()
    f.remover('status')
    await nextTick()
    expect(f.filtros.status).toBe('')
    expect(aplicar).toHaveBeenCalledTimes(1)
    f.filtros.col = 'cliente'
    await nextTick()
    aplicar.mockClear()
    f.limpar()
    await nextTick()
    expect(f.filtros).toEqual(PADRAO)
    expect(aplicar).toHaveBeenCalledTimes(1)
  })

  it('mudanças durante uma busca esperam e geram uma busca só, com os filtros finais', async () => {
    desktop.useDesktop.mockReturnValue(true)
    const pendentes: Array<() => void> = []
    const vistos: string[] = []
    const f = useFilters({ ...PADRAO }, () => {
      vistos.push(f.filtros.status)
      return new Promise<void>((r) => pendentes.push(r))
    })
    f.filtros.status = 'A'
    await nextTick()
    expect(vistos).toEqual(['A'])
    f.filtros.status = 'B'
    await nextTick()
    f.filtros.status = 'C'
    await nextTick()
    // A primeira busca ainda não terminou: nenhuma outra começa junto com ela.
    expect(vistos).toEqual(['A'])
    pendentes[0]()
    await vi.waitFor(() => expect(vistos).toEqual(['A', 'C']))
    pendentes[1]()
    await Promise.resolve()
    expect(vistos).toEqual(['A', 'C'])
  })

  it('abrir não mostra folha', () => {
    desktop.useDesktop.mockReturnValue(true)
    const f = useFilters({ ...PADRAO }, vi.fn())
    f.abrir()
    expect(f.show.value).toBe(false)
  })
})
