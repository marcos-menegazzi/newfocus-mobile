/**
 * HTML sem os tokens `desk:` dos atributos class e sem comentários. Os snapshots do celular
 * comparam o DOM assim: estilos só do desktop podem ser acrescentados, e um `v-if` só do
 * desktop deixa no celular apenas um comentário, que não aparece nem conta no layout.
 */
export function semDesk(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/ class="([^"]*)"/g, (_, classes: string) => {
      const resto = classes.split(/\s+/).filter((c) => c && !c.startsWith('desk:')).join(' ')
      return resto ? ` class="${resto}"` : ''
    })
}
