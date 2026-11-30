/**
 * No desktop o botão direito abriria o menu da própria webview (Recarregar, Inspecionar
 * elemento), que não faz parte do app. Devolve a função que desfaz o bloqueio.
 */
export function bloquearMenuContexto(alvo: Document = document): () => void {
  const impedir = (e: Event) => e.preventDefault()
  alvo.addEventListener('contextmenu', impedir)
  return () => alvo.removeEventListener('contextmenu', impedir)
}
