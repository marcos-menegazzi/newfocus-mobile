import { afterEach, expect, it } from 'vitest'
import { bloquearMenuContexto } from './menuContexto'

let liberar: (() => void) | undefined
afterEach(() => liberar?.())

const clicarComDireito = (alvo: Element) => {
  const evento = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })
  alvo.dispatchEvent(evento)
  return evento
}

it('o botão direito não abre o menu da webview (Recarregar, Inspecionar elemento)', () => {
  const botao = document.body.appendChild(document.createElement('button'))
  liberar = bloquearMenuContexto(document)
  expect(clicarComDireito(botao).defaultPrevented).toBe(true)
  botao.remove()
})

it('vale também dentro de campos de texto', () => {
  const campo = document.body.appendChild(document.createElement('input'))
  liberar = bloquearMenuContexto(document)
  expect(clicarComDireito(campo).defaultPrevented).toBe(true)
  campo.remove()
})

it('desfazer devolve o menu', () => {
  const div = document.body.appendChild(document.createElement('div'))
  bloquearMenuContexto(document)()
  expect(clicarComDireito(div).defaultPrevented).toBe(false)
  div.remove()
})
