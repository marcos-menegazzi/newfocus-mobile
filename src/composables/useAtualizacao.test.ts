import { beforeEach, expect, it, vi } from 'vitest'

const invoke = vi.hoisted(() => vi.fn())
const query = vi.hoisted(() => vi.fn())
const confirmar = vi.hoisted(() => vi.fn())
const notify = vi.hoisted(() => vi.fn())
vi.mock('@tauri-apps/api/core', () => ({ invoke }))
vi.mock('../db/connection', () => ({ query }))
vi.mock('./useConfirm', () => ({ useConfirm: () => ({ confirmar }) }))
vi.mock('./useToast', () => ({ useToast: () => ({ notify }) }))

// O estado é compartilhado no módulo: cada teste carrega um módulo novo.
async function carregar() {
  vi.resetModules()
  const { useAtualizacao } = await import('./useAtualizacao')
  return useAtualizacao()
}

/** Contagens na ordem de PENDENCIAS: clientes, pedidos, visitas. */
function pendencias(clientes: number, pedidos: number, visitas: number) {
  query
    .mockResolvedValueOnce([{ n: clientes }])
    .mockResolvedValueOnce([{ n: pedidos }])
    .mockResolvedValueOnce([{ n: visitas }])
}

beforeEach(() => {
  invoke.mockReset()
  query.mockReset()
  confirmar.mockReset()
  notify.mockReset()
})

it('verificação ao abrir ignora erro', async () => {
  const a = await carregar()
  invoke.mockRejectedValue('sem rede')
  await a.verificar(false)
  expect(invoke).toHaveBeenCalledWith('check_update')
  expect(a.verificacao.value).toBeNull()
  expect(a.disponivel.value).toBeNull()
})

it('verificação manual sem versão nova diz em dia', async () => {
  const a = await carregar()
  invoke.mockResolvedValue(null)
  await a.verificar(true)
  expect(a.verificacao.value).toEqual({ estado: 'em-dia' })
})

it('verificação manual com erro mostra o motivo', async () => {
  const a = await carregar()
  invoke.mockRejectedValue('sem rede')
  await a.verificar(true)
  expect(a.verificacao.value).toEqual({ estado: 'falhou', detalhe: 'sem rede' })
})

it('não verifica de novo enquanto a anterior não termina', async () => {
  const a = await carregar()
  let responder!: (v: null) => void
  invoke.mockReturnValue(new Promise((r) => (responder = r)))
  const primeira = a.verificar(true)
  expect(a.verificacao.value).toEqual({ estado: 'verificando' })
  await a.verificar(true)
  responder(null)
  await primeira
  expect(invoke).toHaveBeenCalledTimes(1)
})

it('versão nova fica disponível', async () => {
  const a = await carregar()
  invoke.mockResolvedValue({ versaoAtual: '3.0.0', versao: '3.0.1', notas: null })
  await a.verificar(false)
  expect(a.disponivel.value?.versao).toBe('3.0.1')
  expect(a.verificacao.value).toBeNull()
})

it('instala sem pendências sem perguntar', async () => {
  const a = await carregar()
  pendencias(0, 0, 0)
  invoke.mockResolvedValue(undefined)
  await a.instalar()
  expect(confirmar).not.toHaveBeenCalled()
  expect(invoke).toHaveBeenCalledWith('install_update')
})

it('com pendências pergunta e respeita o cancelar', async () => {
  const a = await carregar()
  invoke.mockResolvedValueOnce({ versaoAtual: '3.0.0', versao: '3.0.1' })
  await a.verificar(false)
  pendencias(0, 2, 0)
  confirmar.mockResolvedValue(false)
  await a.instalar()
  const opcoes = confirmar.mock.calls[0]![0]
  expect(opcoes.title).toBe('Instalar a versão 3.0.1?')
  expect(opcoes.message).toContain('Pedidos abertos ou pendentes de sincronização')
  expect(opcoes.message).not.toContain('Clientes pendentes')
  expect(opcoes.confirmLabel).toBe('Instalar e reiniciar')
  expect(invoke).not.toHaveBeenCalledWith('install_update')
  expect(a.instalando.value).toBe(false)
})

it('com pendências e confirmado, instala', async () => {
  const a = await carregar()
  pendencias(1, 0, 0)
  confirmar.mockResolvedValue(true)
  invoke.mockResolvedValue(undefined)
  await a.instalar()
  expect(invoke).toHaveBeenCalledWith('install_update')
})

it('falha na instalação avisa e libera o botão', async () => {
  const a = await carregar()
  pendencias(0, 0, 0)
  invoke.mockRejectedValue('assinatura inválida')
  await a.instalar()
  expect(notify).toHaveBeenCalledWith('assinatura inválida', 'error')
  expect(a.instalando.value).toBe(false)
})

it('registro da instalação manda o usuário e ignora falhas', async () => {
  vi.resetModules()
  const { registrarInstalacao } = await import('../platform/atualizacao')
  invoke.mockRejectedValue('offline')
  expect(() => registrarInstalacao('ANA')).not.toThrow()
  expect(invoke).toHaveBeenCalledWith('report_installation', { usuario: 'ANA' })
})
