import { expect, it, vi } from 'vitest'

const plataforma = vi.hoisted(() => ({ ehDesktop: vi.fn(() => false) }))
vi.mock('../platform', () => plataforma)

import { useDesktop } from './useDesktop'

it('é desktop dentro do Tauri', () => {
  plataforma.ehDesktop.mockReturnValue(true)
  expect(useDesktop()).toBe(true)
})

it('não é desktop no celular', () => {
  plataforma.ehDesktop.mockReturnValue(false)
  expect(useDesktop()).toBe(false)
})
