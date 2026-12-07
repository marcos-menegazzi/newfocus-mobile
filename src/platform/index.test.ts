import { expect, it, vi } from 'vitest'

const tauri = vi.hoisted(() => ({ isTauri: vi.fn(() => false) }))
vi.mock('@tauri-apps/api/core', () => tauri)
const cap = vi.hoisted(() => ({ isNativePlatform: vi.fn(() => false) }))
vi.mock('@capacitor/core', () => ({ Capacitor: cap }))

import { ehDesktop, marcarDesktop, temHttpNativo } from './index'

it('desktop quando roda dentro do Tauri', () => {
  tauri.isTauri.mockReturnValue(true)
  cap.isNativePlatform.mockReturnValue(false)
  expect(ehDesktop()).toBe(true)
  expect(temHttpNativo()).toBe(true)
})

it('no navegador não é desktop nem tem HTTP nativo', () => {
  tauri.isTauri.mockReturnValue(false)
  cap.isNativePlatform.mockReturnValue(false)
  expect(ehDesktop()).toBe(false)
  expect(temHttpNativo()).toBe(false)
})

it('no Android/iOS tem HTTP nativo sem ser desktop', () => {
  tauri.isTauri.mockReturnValue(false)
  cap.isNativePlatform.mockReturnValue(true)
  expect(ehDesktop()).toBe(false)
  expect(temHttpNativo()).toBe(true)
})

it('marca o elemento com a classe desktop dentro do Tauri', () => {
  tauri.isTauri.mockReturnValue(true)
  const el = document.createElement('html')
  marcarDesktop(el)
  expect(el.classList.contains('desktop')).toBe(true)
})

it('fora do Tauri não marca o elemento', () => {
  tauri.isTauri.mockReturnValue(false)
  const el = document.createElement('html')
  marcarDesktop(el)
  expect(el.classList.contains('desktop')).toBe(false)
})
