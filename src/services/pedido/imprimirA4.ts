// Pedido em folha A4: a impressão do app desktop (como o imprimirA4.js do app Electron).
import { jsPDF } from 'jspdf'
import { formatNumero, formatReal, mudadata } from '../../lib/format'
import { totaisImpressao, type CabecalhoImpressao, type ItemImpressao } from './imprimir'

const ALTURA_PAGINA = 297
const MARGEM = 15
const DIREITA = 210 - MARGEM
const LARGURA = DIREITA - MARGEM
// Abaixo disso fica o rodapé com o número da página.
const LIMITE = ALTURA_PAGINA - MARGEM - 8
const COLUNA_UNITARIO = 140
const COLUNA_QUANTIDADE = 160
const LARGURA_PRODUTO = 100
const LINHA = 5

export function gerarPdfPedidoA4(numpedido: string | number, cab: CabecalhoImpressao, itens: ItemImpressao[]): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  doc.setProperties({ title: `Pedido ${numpedido}` })
  doc.setLineWidth(0.2)
  let y = MARGEM

  const estilo = (tamanho: number, negrito = false) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal')
    doc.setFontSize(tamanho)
    doc.setTextColor(0)
  }
  const escrever = (texto: string, x: number, alinhar: 'left' | 'right' | 'center' = 'left') =>
    doc.text(texto, x, y, { align: alinhar, baseline: 'top' })

  function cabecalhoTabela() {
    doc.setFillColor(235, 235, 235)
    doc.rect(MARGEM, y - 1, LARGURA, 6, 'F')
    estilo(9, true)
    escrever('Produto', MARGEM + 1)
    escrever('Valor Unit.', COLUNA_UNITARIO, 'right')
    escrever('Quant.', COLUNA_QUANTIDADE, 'right')
    escrever('Valor Total', DIREITA - 1, 'right')
    y += 7
  }

  /** Abre página nova se o bloco não couber; nos itens, repete o cabeçalho da tabela. */
  function garantir(altura: number, tabela = false) {
    if (y + altura <= LIMITE) return
    doc.addPage()
    y = MARGEM
    if (tabela) cabecalhoTabela()
  }

  function paragrafo(texto: string, tamanho = 10, negrito = false) {
    if (!texto.trim()) return
    estilo(tamanho, negrito)
    const altura = tamanho >= 12 ? tamanho / 2 : LINHA
    for (const linha of doc.splitTextToSize(texto, LARGURA) as string[]) {
      garantir(altura)
      estilo(tamanho, negrito)
      escrever(linha, MARGEM)
      y += altura
    }
  }

  const juntar = (partes: unknown[], separador: string) =>
    partes.map((p) => String(p ?? '').trim()).filter(Boolean).join(separador)

  // Identificação
  paragrafo(cab.fantasia ?? '', 14, true)
  paragrafo(`PEDIDO ${numpedido} - Data: ${mudadata(cab.data)}`, 12, true)
  y += 1
  paragrafo(juntar([cab.codcliente, cab.cliente?.trim() || cab.razao, juntar([cab.cidade, cab.estado], ' ')], ' - '))
  paragrafo(juntar([cab.endereco, cab.numero, cab.bairro], ', '))
  paragrafo(juntar([
    (cab.tabela_nome || cab.tabela) && `Tab. Preço: ${cab.tabela_nome || cab.tabela}`,
    cab.condicao && `Cond. Pgto: ${cab.condicao}`,
    cab.operacao && `Operação: ${cab.operacao}`,
  ], ' - '))
  y += 3

  // Itens
  garantir(7 + LINHA, true)
  cabecalhoTabela()
  for (const item of itens) {
    estilo(10)
    const descricao = doc.splitTextToSize(juntar([item.codigo, item.produto], ' - '), LARGURA_PRODUTO) as string[]
    const altura = descricao.length * LINHA
    garantir(altura + 1, true)
    estilo(10)
    descricao.forEach((linha, i) => doc.text(linha, MARGEM + 1, y + i * LINHA, { baseline: 'top' }))
    escrever(formatReal(item.vlunit), COLUNA_UNITARIO, 'right')
    escrever(formatNumero(item.qtd, 6), COLUNA_QUANTIDADE, 'right')
    escrever(formatReal(item.vltotal), DIREITA - 1, 'right')
    y += altura
    doc.setDrawColor(215)
    doc.line(MARGEM, y, DIREITA, y)
    y += 1
  }
  if (!itens.length) paragrafo('Nenhum produto no pedido.')

  // Resumo: quantidades à esquerda, valores à direita.
  const t = totaisImpressao(cab, itens)
  const esquerda = [
    `Itens: ${formatNumero(t.quantidade, 6)}`,
    `Peso: ${formatNumero(t.peso)} kg`,
    ...(Number(cab.retsuc) > 0 ? [`Ret. Sucata: ${formatNumero(cab.retsuc)} kg`] : []),
  ]
  const direita = [`Bruto: R$ ${formatReal(t.bruto)}`, `Desconto: R$ ${formatReal(t.desconto)}`, `Total: R$ ${formatReal(t.total)}`]
  const linhasResumo = Math.max(esquerda.length, direita.length)
  garantir(linhasResumo * LINHA + 4)
  y += 2
  doc.setDrawColor(90)
  doc.line(MARGEM, y, DIREITA, y)
  y += 2
  for (let i = 0; i < linhasResumo; i++) {
    estilo(10)
    if (esquerda[i]) escrever(esquerda[i], MARGEM)
    if (direita[i]) {
      estilo(10, i === direita.length - 1)
      escrever(direita[i], DIREITA, 'right')
    }
    y += LINHA
  }
  y += 3

  if (cab.obsped?.trim()) paragrafo(`Obs.: ${cab.obsped.trim()}`)

  garantir(22)
  y += 14
  doc.setDrawColor(60)
  doc.line(70, y, 140, y)
  y += 1.5
  estilo(9)
  escrever('Assinatura', 105, 'center')

  const paginas = doc.getNumberOfPages()
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i)
    estilo(8)
    doc.setTextColor(90)
    doc.text(`Pedido ${numpedido} - página ${i}/${paginas}`, DIREITA, ALTURA_PAGINA - 10, { align: 'right', baseline: 'top' })
  }
  return doc
}
