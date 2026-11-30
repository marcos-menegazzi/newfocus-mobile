import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const tauri = vi.hoisted(() => ({ isTauri: vi.fn(() => true) }))
vi.mock('@tauri-apps/api/core', () => tauri)
const tauriFetch = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/plugin-http', () => ({ fetch: tauriFetch }))
const cap = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@capacitor/core', () => ({ CapacitorHttp: cap, Capacitor: { isNativePlatform: () => false } }))

import { http } from './http'

const resposta = (corpo: string, tipo: string, status = 200) =>
  new Response(corpo, { status, headers: { 'content-type': tipo } })

/** fetch que só termina quando o sinal aborta. */
function fetchPendurado() {
  tauriFetch.mockImplementation(
    (_url: string, init: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }),
  )
}

beforeEach(() => {
  tauri.isTauri.mockReturnValue(true)
  tauriFetch.mockReset()
  cap.get.mockReset()
  cap.post.mockReset()
})
afterEach(() => vi.useRealTimers())

it('no desktop faz o POST pelo Tauri e devolve o texto', async () => {
  tauriFetch.mockResolvedValue(resposta('<ok/>', 'text/xml; charset=utf-8'))
  const r = await http.post({
    url: 'https://srv/ws', headers: { 'Content-Type': 'text/xml' }, data: '<x/>', connectTimeout: 15000, readTimeout: 120000,
  })
  expect(tauriFetch).toHaveBeenCalledWith('https://srv/ws', expect.objectContaining({
    method: 'POST', body: '<x/>', headers: { 'Content-Type': 'text/xml' }, connectTimeout: 15000,
  }))
  expect(r).toMatchObject({ status: 200, data: '<ok/>', url: 'https://srv/ws' })
  expect(cap.post).not.toHaveBeenCalled()
})

it('no desktop resposta JSON vira objeto mesmo sem responseType', async () => {
  tauriFetch.mockResolvedValue(resposta('{"time":"10:59:00"}', 'application/json'))
  const r = await http.get({ url: 'https://pix/api/timezone' })
  expect(tauriFetch).toHaveBeenCalledWith('https://pix/api/timezone', expect.objectContaining({ method: 'GET' }))
  expect(r.data.time).toBe('10:59:00')
})

it('no desktop responseType json com corpo inválido devolve o texto cru', async () => {
  tauriFetch.mockResolvedValue(resposta('limite', 'text/plain', 429))
  const r = await http.get({ url: 'https://receitaws/x', responseType: 'json' })
  expect(r).toMatchObject({ status: 429, data: 'limite' })
})

it('no desktop o tempo de leitura do SOAP (120 s) não corta a requisição em 60 s', async () => {
  vi.useFakeTimers()
  fetchPendurado()
  const pendente = http.post({ url: 'https://srv/ws', data: '<x/>', readTimeout: 120000 })
  const resultado = vi.fn()
  pendente.then(resultado, resultado)

  await vi.advanceTimersByTimeAsync(60000)
  expect(resultado).not.toHaveBeenCalled()

  await vi.advanceTimersByTimeAsync(60001)
  await expect(pendente).rejects.toThrow(/timed? ?out/i)
})

it('no desktop sem readTimeout espera até 120 s', async () => {
  vi.useFakeTimers()
  fetchPendurado()
  const pendente = http.get({ url: 'https://srv/x' })
  const resultado = vi.fn()
  pendente.then(resultado, resultado)
  await vi.advanceTimersByTimeAsync(119000)
  expect(resultado).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1001)
  await expect(pendente).rejects.toThrow(/timed? ?out/i)
})

it('no desktop erro de rede chega como erro', async () => {
  tauriFetch.mockRejectedValue(new Error('error sending request'))
  await expect(http.get({ url: 'https://srv/x' })).rejects.toThrow('error sending request')
})

it('fora do desktop delega ao CapacitorHttp com o mesmo objeto', async () => {
  tauri.isTauri.mockReturnValue(false)
  const o = { url: 'https://srv/x', responseType: 'json' as const, connectTimeout: 1, readTimeout: 2 }
  cap.get.mockResolvedValue({ status: 200, data: {}, headers: {}, url: o.url })
  await http.get(o)
  expect(cap.get).toHaveBeenCalledWith(o)
  const p = { url: 'https://srv/ws', data: '<x/>' }
  cap.post.mockResolvedValue({ status: 200, data: '', headers: {}, url: p.url })
  await http.post(p)
  expect(cap.post).toHaveBeenCalledWith(p)
  expect(tauriFetch).not.toHaveBeenCalled()
})
