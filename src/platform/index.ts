import { Capacitor } from '@capacitor/core'
import { isTauri } from '@tauri-apps/api/core'

/** Rodando como app desktop (Windows/Linux) dentro do Tauri. */
export function ehDesktop(): boolean {
  return isTauri()
}

/** Há HTTP fora da webview (sem CORS): Android/iOS pelo Capacitor ou desktop pelo Tauri. */
export function temHttpNativo(): boolean {
  return ehDesktop() || Capacitor.isNativePlatform()
}
