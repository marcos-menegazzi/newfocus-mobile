import { expect, it } from 'vitest'
import { semDesk } from './semDesk'

it('tira das classes os tokens desk:, mantendo os demais', () => {
  expect(semDesk('<div class="a desk:grid b desk:lg:grid-cols-2">')).toBe('<div class="a b">')
})

it('remove o atributo class quando só havia tokens desk:', () => {
  expect(semDesk('<div class="desk:grid">')).toBe('<div>')
})

it('não mexe em texto fora de atributos class', () => {
  expect(semDesk('<p>desk:texto</p>')).toBe('<p>desk:texto</p>')
})

it('tira comentários, que não aparecem nem contam no layout', () => {
  expect(semDesk('<div><!--v-if--><p>a</p><!----></div>')).toBe('<div><p>a</p></div>')
})
