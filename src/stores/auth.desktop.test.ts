import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import { abrirBanco, query } from '../test/sqlite'

const plataforma = vi.hoisted(() => ({ ehDesktop: vi.fn(() => true), temHttpNativo: vi.fn(() => true) }))
vi.mock('../platform', () => plataforma)
vi.mock('../db/connection', () => import('../test/sqlite'))
const soap = vi.hoisted(() => ({ soapCommand: vi.fn() }))
vi.mock('../services/soap', async (original) => ({ ...(await original<typeof import('../services/soap')>()), ...soap }))

import { OS_NO_DESKTOP, useAuthStore } from './auth'

const respostaLogin = (snos: string) =>
  new DOMParser().parseFromString(
    `<retorno><seqpedido>10</seqpedido><estoque>S</estoque><bloqueia>N</bloqueia><dias>30</dias>
      <libera>S</libera><sincprod>N</sincprod><limcred>N</limcred><bloqemp>N</bloqemp><bloqcli>N</bloqcli>
      <libmin>N</libmin><snos>${snos}</snos><altcli>S</altcli><obscli>S</obscli><finmob>S</finmob>
      <result>True</result></retorno>`,
    'text/xml',
  )

const entrada = { server: 'srv.example.com', id: 'cliente', licenciada: '1', usuario: 'joao', senha: '123' }

beforeEach(async () => {
  await abrirBanco()
  setActivePinia(createPinia())
  plataforma.ehDesktop.mockReturnValue(true)
})

it('no desktop recusa usuário de OS sem gravar nada', async () => {
  soap.soapCommand.mockResolvedValue(respostaLogin('S'))
  const auth = useAuthStore()
  await expect(auth.login(entrada)).rejects.toThrow(OS_NO_DESKTOP)
  expect(await query('SELECT * FROM usuario')).toEqual([])
  expect(await query('SELECT * FROM numped')).toEqual([])
  expect(auth.loggedIn).toBe(false)
})

it('no desktop o usuário de pedidos entra normalmente', async () => {
  soap.soapCommand.mockResolvedValue(respostaLogin('N'))
  const auth = useAuthStore()
  await auth.login(entrada)
  expect(auth.loggedIn).toBe(true)
  expect(await query('SELECT usuario FROM usuario')).toEqual([{ usuario: 'JOAO' }])
})

it('no celular o usuário de OS continua entrando', async () => {
  plataforma.ehDesktop.mockReturnValue(false)
  soap.soapCommand.mockResolvedValue(respostaLogin('S'))
  const auth = useAuthStore()
  await auth.login(entrada)
  expect(auth.isOs).toBe(true)
})
