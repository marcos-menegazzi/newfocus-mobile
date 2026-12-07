import { Capacitor } from '@capacitor/core'
import { isTauri } from '@tauri-apps/api/core'

/** Rodando como app desktop (Windows/Linux) dentro do Tauri. */
export function ehDesktop(): boolean {
  return isTauri()
}

/**
 * Marca a página como desktop (classe `desktop` no `<html>`): os estilos `desk:` e o layout
 * próprio do desktop só valem com ela. No celular e no tablet a página fica como sempre foi.
 */
export function marcarDesktop(raiz: HTMLElement = document.documentElement): void {
  if (ehDesktop()) raiz.classList.add('desktop')
}

/** Há HTTP fora da webview (sem CORS): Android/iOS pelo Capacitor ou desktop pelo Tauri. */
export function temHttpNativo(): boolean {
  return ehDesktop() || Capacitor.isNativePlatform()
}
