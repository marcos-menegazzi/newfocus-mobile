import postcss, { type AtRule, type Declaration, type Plugin as PostcssPlugin, type Rule } from 'postcss'
import cascadeLayers from '@csstools/postcss-cascade-layers'
import { transform } from 'lightningcss'
import type { Plugin } from 'vite'

/**
 * CSS para WebViews antigos (aparelhos com Android System WebView desatualizado, ex.: Chrome 9x
 * no Android 12). O Tailwind v4 gera CSS para Chrome 111+; num WebView anterior ao Chrome 99
 * tudo o que está dentro de `@layer` é ignorado e o app aparece sem estilo nenhum.
 *
 * No build de produção, sobre o CSS final:
 *  1. lightningcss: cores oklch/lab → rgb (com alvo Chrome 90);
 *  2. @csstools/postcss-cascade-layers: remove os `@layer` mantendo a precedência entre camadas
 *     (por especificidade). Exige todo o CSS num arquivo só (`build.cssCodeSplit: false`):
 *     estilos fora de camada só ganham das camadas se estiverem no mesmo arquivo;
 *  3. `dvh`/`svh`/`lvh` (Chrome 108) ganham uma declaração anterior em `vh`;
 *  4. `translate`/`scale`/`rotate` soltos (Chrome 104) ganham um `transform` equivalente dentro de
 *     `@supports not (translate: 0)`, que só vale onde essas propriedades não existem.
 */

/** Chrome 90, no formato do lightningcss (major << 16). */
const ALVO = { chrome: 90 << 16, android: 90 << 16 }

const VIEWPORT_DINAMICO = /(\d)(?:d|s|l)v(h|w)\b/g

function vhAlternativo(): PostcssPlugin {
  return {
    postcssPlugin: 'newfocus-vh-alternativo',
    Declaration(decl: Declaration) {
      if (!VIEWPORT_DINAMICO.test(decl.value)) return
      VIEWPORT_DINAMICO.lastIndex = 0
      const prev = decl.prev()
      const valor = decl.value.replace(VIEWPORT_DINAMICO, '$1v$2')
      if (prev?.type === 'decl' && prev.prop === decl.prop && prev.value === valor) return
      decl.cloneBefore({ value: valor })
    },
  }
}

/** "105%" → "1.05"; números e var() ficam como estão. */
function escala(v: string): string {
  const m = /^(-?[\d.]+)%$/.exec(v.trim())
  return m ? String(Number(m[1]) / 100) : v.trim()
}

/** Valor literal de uma variável declarada na própria regra (ex.: --tw-scale-x: 105%). */
function local(rule: Rule, prop: string): string | undefined {
  let valor: string | undefined
  rule.walkDecls(prop, (d) => {
    valor = d.value
  })
  return valor
}

function transformAlternativo(): PostcssPlugin {
  return {
    postcssPlugin: 'newfocus-transform-alternativo',
    OnceExit(root) {
      root.walkRules((rule) => {
        if (rule.parent?.type === 'atrule' && (rule.parent as AtRule).name === 'keyframes') return
        const partes: string[] = []
        rule.each((n) => {
          if (n.type !== 'decl') return
          if (n.prop === 'translate') {
            const [x, y = '0'] = n.value.split(/\s+(?![^(]*\))/)
            partes.push(`translate(${x}, ${y})`)
          } else if (n.prop === 'rotate') {
            partes.push(`rotate(${n.value})`)
          } else if (n.prop === 'scale') {
            const [sx, sy] = n.value.split(/\s+(?![^(]*\))/)
            // As variáveis de escala do Tailwind são porcentagens: usa o valor desta regra.
            const x = escala(sx === 'var(--tw-scale-x)' ? (local(rule, '--tw-scale-x') ?? '1') : sx)
            const y = escala(sy === undefined ? x : sy === 'var(--tw-scale-y)' ? (local(rule, '--tw-scale-y') ?? '1') : sy)
            partes.push(`scale(${x}, ${y})`)
          }
        })
        if (partes.length === 0) return
        const suporte = postcss.atRule({ name: 'supports', params: 'not (translate: 0)' })
        suporte.append(postcss.rule({ selector: rule.selector }).append({ prop: 'transform', value: partes.join(' ') }))
        rule.after(suporte)
      })
    },
  }
}

export async function cssCompat(css: string): Promise<string> {
  const cores = transform({
    filename: 'app.css',
    code: Buffer.from(css),
    minify: false,
    targets: ALVO,
  }).code.toString()
  const semCamadas = await postcss([cascadeLayers()]).process(cores, { from: undefined })
  const final = await postcss([vhAlternativo(), transformAlternativo()]).process(semCamadas.css, { from: undefined })
  return final.css
}

export function cssCompatPlugin(): Plugin {
  return {
    name: 'newfocus:css-compat',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_, bundle) {
      for (const arquivo of Object.values(bundle)) {
        if (arquivo.type !== 'asset' || !arquivo.fileName.endsWith('.css')) continue
        arquivo.source = await cssCompat(String(arquivo.source))
      }
    },
  }
}
