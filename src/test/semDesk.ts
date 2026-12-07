/**
 * HTML sem os tokens `desk:` dos atributos class. Os snapshots do celular comparam o DOM
 * assim: estilos só do desktop podem ser acrescentados sem mudar o que o celular recebe.
 */
export function semDesk(html: string): string {
  return html.replace(/ class="([^"]*)"/g, (_, classes: string) => {
    const resto = classes.split(/\s+/).filter((c) => c && !c.startsWith('desk:')).join(' ')
    return resto ? ` class="${resto}"` : ''
  })
}
