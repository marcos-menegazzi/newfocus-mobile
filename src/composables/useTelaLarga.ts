import { onBeforeUnmount, onMounted, readonly, ref } from 'vue'

/** A partir desta largura (desktop, tablet deitado) o menu fica fixo ao lado do conteúdo. */
export const LARGURA_LARGA = 1024

/** A janela tem pelo menos `minimo` px de largura (padrão: a do menu fixo), acompanhando mudanças. */
export function useTelaLarga(minimo = LARGURA_LARGA) {
  const consulta = typeof window.matchMedia === 'function'
    ? window.matchMedia(`(min-width: ${minimo}px)`)
    : null
  const telaLarga = ref(consulta?.matches ?? false)
  const mudou = (e: { matches: boolean }) => { telaLarga.value = e.matches }

  onMounted(() => consulta?.addEventListener('change', mudou))
  onBeforeUnmount(() => consulta?.removeEventListener('change', mudou))

  return { telaLarga: readonly(telaLarga) }
}
