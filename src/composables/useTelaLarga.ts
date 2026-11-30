import { onBeforeUnmount, onMounted, readonly, ref } from 'vue'

/** A partir desta largura (desktop, tablet deitado) o menu fica fixo ao lado do conteúdo. */
export const LARGURA_LARGA = 1024

export function useTelaLarga() {
  const consulta = typeof window.matchMedia === 'function'
    ? window.matchMedia(`(min-width: ${LARGURA_LARGA}px)`)
    : null
  const telaLarga = ref(consulta?.matches ?? false)
  const mudou = (e: { matches: boolean }) => { telaLarga.value = e.matches }

  onMounted(() => consulta?.addEventListener('change', mudou))
  onBeforeUnmount(() => consulta?.removeEventListener('change', mudou))

  return { telaLarga: readonly(telaLarga) }
}
