import { invoke } from '@tauri-apps/api/core'

/** Versão nova anunciada pelo servidor de atualizações (comando `check_update`). */
export interface InfoAtualizacao {
  versaoAtual: string
  versao: string
  notas?: string | null
}

/** `null`: em dia, ou o build não tem atualização automática (`npm run desktop:build`). */
export function verificarAtualizacao(): Promise<InfoAtualizacao | null> {
  return invoke<InfoAtualizacao | null>('check_update')
}

/** Baixa, confere a assinatura, instala e reinicia o app (só volta se falhar). */
export function instalarAtualizacao(): Promise<void> {
  return invoke('install_update')
}

/** Informa a instalação ao servidor, em segundo plano; falhas são ignoradas. */
export function registrarInstalacao(usuario?: string): void {
  invoke('report_installation', { usuario: usuario ?? null }).catch(() => {})
}
