import { ehDesktop } from '../platform'

/**
 * Layout do desktop (app Tauri). Não muda durante a execução, por isso não é reativo.
 * Use em `v-if` para estrutura que só existe no desktop; estilo só do desktop vai em `desk:`.
 */
export function useDesktop(): boolean {
  return ehDesktop()
}
