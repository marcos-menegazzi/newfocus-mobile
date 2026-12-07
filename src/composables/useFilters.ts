import { reactive, ref, watch } from 'vue'
import { useDesktop } from './useDesktop'

// Celular: filtros editados num rascunho dentro do modal; só valem ao aplicar.
// Desktop: os filtros ficam numa barra sempre à vista (PainelFiltros), então o rascunho é o
// próprio filtro e cada mudança aplica na hora (uma busca por tique, mesmo mudando vários campos).
// Mudanças feitas durante uma busca esperam ela terminar e geram uma busca só, com os filtros
// finais: buscas simultâneas poderiam terminar fora de ordem e mostrar o resultado de um filtro antigo.
export function useFilters<T extends Record<string, unknown>>(defaults: T, onApply: () => unknown) {
  const desktop = useDesktop()
  const filtros = reactive({ ...defaults }) as T
  const draft = desktop ? filtros : (reactive({ ...defaults }) as T)
  const show = ref(false)

  let buscando = false
  let pendente = false
  async function aplicarEmSerie() {
    if (buscando) {
      pendente = true
      return
    }
    buscando = true
    try {
      do {
        pendente = false
        await onApply()
      } while (pendente)
    } finally {
      buscando = false
    }
  }

  if (desktop) watch(filtros, () => void aplicarEmSerie(), { deep: true })

  function abrir() {
    if (desktop) return
    Object.assign(draft, filtros)
    show.value = true
  }

  function aplicar() {
    if (desktop) return onApply()
    Object.assign(filtros, draft)
    show.value = false
    onApply()
  }

  function limpar() {
    Object.assign(draft, defaults)
  }

  function remover(key: string) {
    ;(filtros as Record<string, unknown>)[key] = defaults[key]
    if (!desktop) onApply()
  }

  return { filtros, draft, show, abrir, aplicar, limpar, remover }
}
